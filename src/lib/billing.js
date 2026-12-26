import crypto from "node:crypto";
import Stripe from "stripe";
import {
  PLAN_MONTHLY_CENTS,
  PLAN_YEARLY_CENTS,
  STRIPE_LOOKUP_MONTHLY,
  STRIPE_LOOKUP_YEARLY,
  configuredBaseUrl,
  isHostedProduction,
} from "./config.js";
import { sql } from "./db.js";
import { trackServerEvent } from "./analytics.js";

const STRIPE_API_VERSION = "2026-12-16.endive";
const priceCache = { monthly: "", yearly: "" };
let priceLookupForTests = null;

export function clearPriceCache() {
  priceCache.monthly = "";
  priceCache.yearly = "";
}

export function setPriceLookupForTests(fn) {
  priceLookupForTests = fn;
}

function env(name) {
  return (process.env[name] || "").trim();
}

export function billingConfigured() {
  return Boolean(env("STRIPE_SECRET_KEY"));
}

export function webhookConfigured() {
  return Boolean(env("STRIPE_SECRET_KEY") && env("STRIPE_WEBHOOK_SECRET"));
}

function stripeClient() {
  const key = env("STRIPE_SECRET_KEY");
  if (!key) return null;
  return new Stripe(key, { apiVersion: STRIPE_API_VERSION });
}

function planSpec(plan) {
  if (plan === "monthly") {
    return {
      plan: "monthly",
      lookup: STRIPE_LOOKUP_MONTHLY,
      amount: PLAN_MONTHLY_CENTS,
      interval: "month",
      name: "KovaQuote Monthly",
      envPrice: env("STRIPE_PRICE_MONTHLY"),
    };
  }
  if (plan === "yearly") {
    return {
      plan: "yearly",
      lookup: STRIPE_LOOKUP_YEARLY,
      amount: PLAN_YEARLY_CENTS,
      interval: "year",
      name: "KovaQuote Yearly",
      envPrice: env("STRIPE_PRICE_YEARLY"),
    };
  }
  return null;
}

function priceMatches(price, spec) {
  return (
    price &&
    price.unit_amount === spec.amount &&
    String(price.currency || "").toLowerCase() === "usd" &&
    price.recurring?.interval === spec.interval
  );
}

async function lookupOrCreatePrice(stripe, spec) {
  if (spec.envPrice) {
    const existing = await stripe.prices.retrieve(spec.envPrice);
    if (!priceMatches(existing, spec)) {
      const err = new Error("Checkout price does not match the pricing page.");
      err.statusCode = 500;
      throw err;
    }
    return existing.id;
  }
  const listed = await stripe.prices.list({ lookup_keys: [spec.lookup], active: true, limit: 1 });
  const found = listed.data?.[0];
  if (found) {
    if (!priceMatches(found, spec)) {
      const err = new Error("Checkout price does not match the pricing page.");
      err.statusCode = 500;
      throw err;
    }
    return found.id;
  }
  const product = await stripe.products.create({
    name: spec.name,
    metadata: { kovaquote_plan: spec.plan },
  });
  const created = await stripe.prices.create({
    product: product.id,
    currency: "usd",
    unit_amount: spec.amount,
    recurring: { interval: spec.interval },
    lookup_key: spec.lookup,
    metadata: { kovaquote_plan: spec.plan },
  });
  return created.id;
}

async function priceIdForPlan(plan) {
  const spec = planSpec(plan);
  if (!spec) return "";
  if (priceCache[plan]) return priceCache[plan];
  const stripe = stripeClient();
  if (!stripe) return spec.envPrice;
  const id = await lookupOrCreatePrice(stripe, spec);
  priceCache[plan] = id;
  return id;
}

export function planFromPriceId(priceId) {
  const id = String(priceId || "");
  if (!id) return "";
  if (id === env("STRIPE_PRICE_MONTHLY") || id === priceCache.monthly) return "monthly";
  if (id === env("STRIPE_PRICE_YEARLY") || id === priceCache.yearly) return "yearly";
  return "";
}

export function planFromPrice(price) {
  if (!price) return "";
  const byId = planFromPriceId(typeof price === "string" ? price : price.id);
  if (byId) return byId;
  if (typeof price !== "object") return "";
  const lookup = price.lookup_key || "";
  if (lookup === STRIPE_LOOKUP_MONTHLY) return "monthly";
  if (lookup === STRIPE_LOOKUP_YEARLY) return "yearly";
  const metaPlan = price.metadata?.kovaquote_plan || "";
  if (metaPlan === "monthly" || metaPlan === "yearly") return metaPlan;
  if (price.unit_amount === PLAN_MONTHLY_CENTS && price.recurring?.interval === "month") return "monthly";
  if (price.unit_amount === PLAN_YEARLY_CENTS && price.recurring?.interval === "year") return "yearly";
  return "";
}

function priceNeedsLookup(price) {
  if (!price) return false;
  if (typeof price === "string") return true;
  return Boolean(price.id) && !price.lookup_key && !price.metadata?.kovaquote_plan && price.unit_amount == null;
}

async function resolvePrice(price) {
  if (!priceNeedsLookup(price)) return price;
  const id = typeof price === "string" ? price : price.id;
  if (priceLookupForTests) return priceLookupForTests(id);
  const stripe = stripeClient();
  if (!stripe || !id) return price;
  try {
    return await stripe.prices.retrieve(id);
  } catch (error) {
    console.error("Could not retrieve Stripe price", id, error?.message || error);
    return price;
  }
}

async function planFromPriceResolved(price) {
  const direct = planFromPrice(price);
  if (direct) return direct;
  return planFromPrice(await resolvePrice(price));
}

function httpOrigin(value) {
  try {
    const parsed = new URL(String(value || ""));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (parsed.username || parsed.password || !parsed.host) return "";
    return parsed.origin;
  } catch {
    return "";
  }
}

export function checkoutBaseUrl(request) {
  const configured = httpOrigin(configuredBaseUrl());
  if (configured) return configured;

  const origin = httpOrigin(request?.headers?.get("origin"));
  const site = request?.headers?.get("sec-fetch-site") || "";
  let requestOrigin = "";
  try {
    requestOrigin = httpOrigin(new URL(request.url).origin);
  } catch {
    requestOrigin = "";
  }

  // Published hosting rewrites Host and the request URL to the provider
  // address. The browser Origin is the address the app is served on, but only
  // a same-origin request can be trusted, and only for http(s).
  if (isHostedProduction()) {
    if (origin && (site === "same-origin" || site === "none")) return origin;
    return "";
  }

  if (origin && requestOrigin && origin === requestOrigin) return origin;
  if (requestOrigin) return requestOrigin;
  return "http://127.0.0.1:3000";
}

function integrationIdentifier() {
  const suffix = crypto.randomBytes(6).toString("base64url").replace(/[^a-z]/gi, "x").slice(0, 8).padEnd(8, "a");
  return `kovaquote_checkout_${suffix}`;
}

export async function createCheckoutSession({ user, plan, request }) {
  if (!billingConfigured()) {
    const err = new Error("Checkout is not connected yet.");
    err.statusCode = 409;
    err.code = "CHECKOUT_UNAVAILABLE";
    throw err;
  }
  if (plan !== "monthly" && plan !== "yearly") {
    const err = new Error("Choose Monthly or Yearly.");
    err.statusCode = 400;
    throw err;
  }
  const stripe = stripeClient();
  const price = await priceIdForPlan(plan);
  const base = checkoutBaseUrl(request);
  if (!base) {
    const err = new Error("Checkout return address is not available.");
    err.statusCode = 500;
    throw err;
  }
  const payload = {
    mode: "subscription",
    line_items: [{ price, quantity: 1 }],
    success_url: `${base}/settings?billing=success`,
    cancel_url: `${base}/pricing?billing=cancel`,
    client_reference_id: String(user.id),
    integration_identifier: integrationIdentifier(),
    metadata: { user_id: String(user.id), plan },
    subscription_data: { metadata: { user_id: String(user.id), plan } },
  };
  if (user.stripe_customer_id) payload.customer = user.stripe_customer_id;
  else payload.customer_email = user.email;
  const session = await stripe.checkout.sessions.create(payload);
  if (!session?.url) {
    const err = new Error("Checkout is not connected yet.");
    err.statusCode = 409;
    throw err;
  }
  return session;
}

export async function createPortalSession({ user, request }) {
  if (!billingConfigured() || !user.stripe_customer_id) {
    const err = new Error("Checkout is not connected yet.");
    err.statusCode = 409;
    err.code = "CHECKOUT_UNAVAILABLE";
    throw err;
  }
  const stripe = stripeClient();
  const base = checkoutBaseUrl(request);
  if (!base) {
    const err = new Error("Checkout return address is not available.");
    err.statusCode = 500;
    throw err;
  }
  const session = await stripe.billingPortal.sessions.create({
    customer: user.stripe_customer_id,
    return_url: `${base}/settings`,
  });
  return session;
}

export function constructWebhookEvent(rawBody, signature) {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  const stripe = stripeClient() || new Stripe("sk_test_webhook_verify_only", { apiVersion: STRIPE_API_VERSION });
  if (!secret) {
    const err = new Error("Webhook secret is not set.");
    err.statusCode = 503;
    throw err;
  }
  return stripe.webhooks.constructEvent(rawBody, signature, secret);
}

async function alreadyProcessed(eventId) {
  const rows = await sql("SELECT id FROM stripe_events WHERE id = $1", [eventId]);
  return rows.length > 0;
}

async function markProcessed(eventId) {
  await sql("INSERT INTO stripe_events (id) VALUES ($1) ON CONFLICT (id) DO NOTHING", [eventId]);
}

async function findUserByStripe({ customerId, subscriptionId, userId }) {
  const numericUserId = Number(userId);
  if (userId && Number.isSafeInteger(numericUserId) && numericUserId > 0) {
    const rows = await sql("SELECT id, plan, stripe_customer_id, stripe_subscription_id FROM users WHERE id = $1", [numericUserId]);
    if (rows[0]) return rows[0];
  }
  if (subscriptionId) {
    const rows = await sql(
      "SELECT id, plan, stripe_customer_id, stripe_subscription_id FROM users WHERE stripe_subscription_id = $1",
      [subscriptionId],
    );
    if (rows[0]) return rows[0];
  }
  if (customerId) {
    const rows = await sql(
      "SELECT id, plan, stripe_customer_id, stripe_subscription_id FROM users WHERE stripe_customer_id = $1",
      [customerId],
    );
    if (rows[0]) return rows[0];
  }
  return null;
}

async function setUserBilling(userId, { plan, customerId, subscriptionId }, previousPlan = "") {
  await sql(
    `UPDATE users
     SET plan = $1,
         stripe_customer_id = CASE WHEN $2 <> '' THEN $2 ELSE stripe_customer_id END,
         stripe_subscription_id = CASE WHEN $3 <> '' THEN $3 ELSE stripe_subscription_id END
     WHERE id = $4`,
    [plan, customerId || "", subscriptionId || "", userId],
  );
  if (plan === "monthly" || plan === "yearly") {
    if (previousPlan !== plan) {
      trackServerEvent(null, { userId, eventName: "subscription_activated", path: "/api/stripe/webhook", label: plan, metadata: { plan, subscriptionId } });
    }
  } else if (plan === "free" && (previousPlan === "monthly" || previousPlan === "yearly")) {
    trackServerEvent(null, { userId, eventName: "subscription_canceled", path: "/api/stripe/webhook", label: previousPlan, metadata: { previousPlan } });
  }
}

function subscriptionPrice(subscription) {
  const item = subscription?.items?.data?.[0];
  return item?.price || item?.plan || null;
}

async function planFromSubscription(subscription) {
  const status = String(subscription?.status || "");
  if (status === "canceled" || status === "unpaid" || status === "incomplete_expired") return "free";
  if (status === "active" || status === "trialing" || status === "past_due") {
    return planFromPriceResolved(subscriptionPrice(subscription));
  }
  return "";
}

async function applySubscription(subscription, fallbackUserId = "") {
  if (!subscription) return { ok: true };
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id || "";
  const user = await findUserByStripe({
    customerId,
    subscriptionId: subscription.id,
    userId: fallbackUserId || subscription.metadata?.user_id,
  });
  if (!user) return { ok: true };
  const nextPlan = await planFromSubscription(subscription);
  if (!nextPlan) {
    console.error("Could not determine KovaQuote plan for subscription", subscription.id);
    return { ok: false };
  }
  await setUserBilling(user.id, {
    plan: nextPlan,
    customerId,
    subscriptionId: nextPlan === "free" ? "" : subscription.id,
  }, user.plan);
  return { ok: true };
}

async function retrieveSubscription(stripe, subscriptionId) {
  if (!stripe || !subscriptionId) return null;
  try {
    return await stripe.subscriptions.retrieve(subscriptionId, { expand: ["items.data.price"] });
  } catch {
    return null;
  }
}

export async function applyStripeEvent(event) {
  if (!event?.id) return { ok: false };
  if (await alreadyProcessed(event.id)) return { ok: true, duplicate: true };

  const stripe = stripeClient();
  const object = event.data?.object || {};

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const paid = object.payment_status === "paid" || object.status === "complete";
    if (paid && object.mode === "subscription") {
      const subscriptionId = typeof object.subscription === "string" ? object.subscription : object.subscription?.id;
      const subscription = object.subscription && typeof object.subscription === "object"
        ? object.subscription
        : await retrieveSubscription(stripe, subscriptionId);
      if (subscription) {
        const applied = await applySubscription(subscription, object.client_reference_id || object.metadata?.user_id);
        if (!applied.ok) return applied;
      } else {
        const user = await findUserByStripe({
          customerId: typeof object.customer === "string" ? object.customer : "",
          subscriptionId: subscriptionId || "",
          userId: object.client_reference_id || object.metadata?.user_id,
        });
        const plan = object.metadata?.plan === "yearly" ? "yearly" : object.metadata?.plan === "monthly" ? "monthly" : "";
        if (user && plan) {
          await setUserBilling(user.id, {
            plan,
            customerId: typeof object.customer === "string" ? object.customer : "",
            subscriptionId: subscriptionId || "",
          });
        }
      }
    }
  } else if (
    event.type === "customer.subscription.created" ||
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted"
  ) {
    const applied = await applySubscription(object);
    if (!applied.ok) return applied;
  } else if (event.type === "invoice.paid") {
    const subscriptionId = typeof object.subscription === "string" ? object.subscription : object.subscription?.id;
    const subscription = await retrieveSubscription(stripe, subscriptionId);
    if (subscription) {
      const applied = await applySubscription(subscription);
      if (!applied.ok) return applied;
    }
  } else if (event.type === "invoice.payment_failed") {
    const subscriptionId = typeof object.subscription === "string" ? object.subscription : object.subscription?.id;
    const subscription = await retrieveSubscription(stripe, subscriptionId);
    if (subscription) {
      const applied = await applySubscription(subscription);
      if (!applied.ok) return applied;
    }
  } else if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
    const invoiceId = typeof object.invoice === "string" ? object.invoice : object.invoice?.id;
    if (stripe && invoiceId) {
      try {
        const invoice = await stripe.invoices.retrieve(invoiceId);
        const subscriptionId = typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription?.id;
        const subscription = await retrieveSubscription(stripe, subscriptionId);
        if (subscription) {
          const applied = await applySubscription(subscription);
          if (!applied.ok) return applied;
        }
      } catch {
        // Keep the current plan if the related subscription cannot be loaded.
      }
    }
  }

  await markProcessed(event.id);
  return { ok: true };
}
