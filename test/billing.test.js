import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import Stripe from "stripe";
import {
  applyStripeEvent,
  checkoutBaseUrl,
  clearPriceCache,
  constructWebhookEvent,
  setPriceLookupForTests,
} from "../src/lib/billing.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { createUser } from "../src/lib/store.js";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";
process.env.STRIPE_SECRET_KEY = "sk_test_fixture_only";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_fixture_secret";
process.env.STRIPE_PRICE_MONTHLY = "price_monthly_fixture";
process.env.STRIPE_PRICE_YEARLY = "price_yearly_fixture";

describe("Stripe webhook fixtures", () => {
  before(async () => {
    await createUser({ email: "paid@example.com", password: "correct-horse", businessName: "Paid Co" });
    await sql("UPDATE users SET stripe_customer_id = $1 WHERE email = $2", ["cus_fixture", "paid@example.com"]);
  });

  after(async () => {
    await closeLocalDb();
  });

  test("rejects an invalid signature and upgrades or downgrades from signed events", async () => {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const payload = JSON.stringify({
      id: "evt_monthly_1",
      object: "event",
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_fixture",
          object: "subscription",
          status: "active",
          customer: "cus_fixture",
          items: { data: [{ price: { id: "price_monthly_fixture" } }] },
        },
      },
    });
    assert.throws(() => constructWebhookEvent(payload, "bad"));
    const header = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    const event = constructWebhookEvent(payload, header);
    await applyStripeEvent(event);
    const upgraded = (await sql("SELECT plan, stripe_subscription_id FROM users WHERE email = $1", ["paid@example.com"]))[0];
    assert.equal(upgraded.plan, "monthly");
    assert.equal(upgraded.stripe_subscription_id, "sub_fixture");

    const cancelPayload = JSON.stringify({
      id: "evt_cancel_1",
      object: "event",
      type: "customer.subscription.deleted",
      data: {
        object: {
          id: "sub_fixture",
          object: "subscription",
          status: "canceled",
          customer: "cus_fixture",
          items: { data: [{ price: { id: "price_monthly_fixture" } }] },
        },
      },
    });
    const cancelHeader = stripe.webhooks.generateTestHeaderString({
      payload: cancelPayload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    await applyStripeEvent(constructWebhookEvent(cancelPayload, cancelHeader));
    const downgraded = (await sql("SELECT plan FROM users WHERE email = $1", ["paid@example.com"]))[0];
    assert.equal(downgraded.plan, "free");

    const expiredPayload = JSON.stringify({
      id: "evt_expired_1",
      object: "event",
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_fixture",
          object: "subscription",
          status: "incomplete_expired",
          customer: "cus_fixture",
          items: { data: [{ price: { id: "price_yearly_fixture" } }] },
        },
      },
    });
    await sql("UPDATE users SET plan = 'yearly' WHERE email = $1", ["paid@example.com"]);
    const expiredHeader = stripe.webhooks.generateTestHeaderString({
      payload: expiredPayload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    await applyStripeEvent(constructWebhookEvent(expiredPayload, expiredHeader));
    const expired = (await sql("SELECT plan FROM users WHERE email = $1", ["paid@example.com"]))[0];
    assert.equal(expired.plan, "free");
  });

  test("checkout return URLs use the served address when PUBLIC_BASE_URL is unset", () => {
    const previousBase = process.env.PUBLIC_BASE_URL;
    const previousApp = process.env.CURSOR_APP_ID;
    delete process.env.PUBLIC_BASE_URL;
    process.env.CURSOR_APP_ID = "app_test_return";
    try {
      const request = new Request("https://provider.internal/billing/checkout", {
        method: "POST",
        headers: { origin: "https://kovaquote.apps.grok.bot", "sec-fetch-site": "same-origin" },
      });
      assert.equal(checkoutBaseUrl(request), "https://kovaquote.apps.grok.bot");
      assert.notEqual(checkoutBaseUrl(request), "https://kovaquote.com");
      const foreign = new Request("https://provider.internal/billing/checkout", {
        method: "POST",
        headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
      });
      assert.equal(checkoutBaseUrl(foreign), "");
      const scripted = new Request("https://provider.internal/billing/checkout", {
        method: "POST",
        headers: { origin: "javascript:alert(1)", "sec-fetch-site": "same-origin" },
      });
      assert.equal(checkoutBaseUrl(scripted), "");
    } finally {
      if (previousBase === undefined) delete process.env.PUBLIC_BASE_URL;
      else process.env.PUBLIC_BASE_URL = previousBase;
      if (previousApp === undefined) delete process.env.CURSOR_APP_ID;
      else process.env.CURSOR_APP_ID = previousApp;
    }
  });

  test("maps a price that has only an id after the cache is empty", async () => {
    const previousMonthly = process.env.STRIPE_PRICE_MONTHLY;
    const previousYearly = process.env.STRIPE_PRICE_YEARLY;
    delete process.env.STRIPE_PRICE_MONTHLY;
    delete process.env.STRIPE_PRICE_YEARLY;
    clearPriceCache();
    setPriceLookupForTests(async (id) => {
      if (id !== "price_lookup_only") return null;
      return {
        id,
        lookup_key: "kovaquote_monthly",
        unit_amount: 1900,
        recurring: { interval: "month" },
        metadata: { kovaquote_plan: "monthly" },
      };
    });
    try {
      await sql("UPDATE users SET plan = 'free', stripe_subscription_id = '' WHERE email = $1", ["paid@example.com"]);
      const payload = JSON.stringify({
        id: "evt_lookup_only",
        object: "event",
        type: "customer.subscription.updated",
        data: {
          object: {
            id: "sub_lookup",
            object: "subscription",
            status: "active",
            customer: "cus_fixture",
            items: { data: [{ price: { id: "price_lookup_only" } }] },
          },
        },
      });
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const header = stripe.webhooks.generateTestHeaderString({
        payload,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });
      const result = await applyStripeEvent(constructWebhookEvent(payload, header));
      assert.equal(result.ok, true);
      const upgraded = (await sql("SELECT plan FROM users WHERE email = $1", ["paid@example.com"]))[0];
      assert.equal(upgraded.plan, "monthly");

      setPriceLookupForTests(async () => null);
      await sql("UPDATE users SET plan = 'free' WHERE email = $1", ["paid@example.com"]);
      const unknownPayload = JSON.stringify({
        id: "evt_unknown_price",
        object: "event",
        type: "customer.subscription.updated",
        data: {
          object: {
            id: "sub_unknown",
            object: "subscription",
            status: "active",
            customer: "cus_fixture",
            items: { data: [{ price: { id: "price_unknown" } }] },
          },
        },
      });
      const unknownHeader = stripe.webhooks.generateTestHeaderString({
        payload: unknownPayload,
        secret: process.env.STRIPE_WEBHOOK_SECRET,
      });
      const failed = await applyStripeEvent(constructWebhookEvent(unknownPayload, unknownHeader));
      assert.equal(failed.ok, false);
      const unchanged = (await sql("SELECT plan FROM users WHERE email = $1", ["paid@example.com"]))[0];
      assert.equal(unchanged.plan, "free");
      const processed = await sql("SELECT id FROM stripe_events WHERE id = $1", ["evt_unknown_price"]);
      assert.equal(processed.length, 0);
    } finally {
      setPriceLookupForTests(null);
      process.env.STRIPE_PRICE_MONTHLY = previousMonthly;
      process.env.STRIPE_PRICE_YEARLY = previousYearly;
    }
  });
});
