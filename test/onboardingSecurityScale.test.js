import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { MAX_RATE_LIMIT_BUCKETS, checkRateLimit, clearRateLimits, getRateLimitStats } from "../src/lib/ratelimit.js";

function makeReq(path, { method = "GET", cookie = "", json, form, headers: extra = {}, https = false } = {}) {
  const headers = new Headers({ host: "kovaquote.test", origin: https ? "https://kovaquote.test" : "http://kovaquote.test", ...extra });
  if (https) headers.set("x-forwarded-proto", "https");
  if (cookie) headers.set("cookie", cookie);
  if (method !== "GET" && method !== "HEAD" && !headers.has("sec-fetch-site")) {
    headers.set("sec-fetch-site", "same-origin");
  }
  let body;
  if (json !== undefined) {
    headers.set("content-type", "application/json");
    headers.set("accept", "application/json");
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    headers.set("content-type", "application/x-www-form-urlencoded");
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(form)) {
      if (Array.isArray(v)) {
        for (const item of v) params.append(k, String(item));
      } else if (v !== undefined && v !== null) {
        params.append(k, String(v));
      }
    }
    body = params.toString();
  }
  const base = https ? "https://kovaquote.test" : "http://kovaquote.test";
  return new Request(base + path, { method, headers, body });
}

async function send(path, opts) {
  const res = await handleRequest(makeReq(path, opts));
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString("utf8");
  return { status: res.status, headers: res.headers, buf, text, json: () => JSON.parse(text) };
}

function extractCookie(res) {
  const raw = res.headers.get("set-cookie") || "";
  const m = raw.match(/kq_session=[^;]+/);
  return m ? m[0] : "";
}

describe("Post-Signup 5-Step Guided Setup Wizard, Security Hardening & Scale", () => {
  after(async () => {
    clearRateLimits();
    delete process.env.KOVAQUOTE_TEST_RATELIMIT;
    await closeLocalDb();
  });

  it("auto-routes new signup into Step 1 of Guided Setup Wizard and completes all 5 steps with persistence", async () => {
    const signup = await send("/signup", {
      method: "POST",
      form: { email: "wizard-pro@example.com", password: "strongpassword123", business_name: "Summit Care LLC" },
    });
    assert.equal(signup.status, 303);
    assert.equal(signup.headers.get("location"), "/setup?step=1");
    const cookieAfterSignup = extractCookie(signup);
    const setup1 = await send("/setup?step=1", { cookie: cookieAfterSignup });
    assert.equal(setup1.status, 200);
    assert.match(setup1.text, /Step 1 of 5/);
    assert.match(setup1.text, /Save this recovery code/);
    assert.match(setup1.text, /class="recovery-code num">/);
    const cookie = extractCookie(signup);
    assert.ok(cookie, "signup should set session cookie immediately");

    // Step 1: Business Profile & Defaults
    const step1 = await send("/setup/step/1", {
      method: "POST",
      cookie,
      form: {
        business_name: "Summit Care Pro",
        service_trade: "Landscaping",
        business_phone: "(555) 890-1234",
        business_email: "hello@summitcare.example",
        default_tax_percent: "7.5",
        default_expiry_days: "21",
        default_terms: "Includes labor and disposal. Excludes hidden root damage.",
      },
    });
    assert.equal(step1.status, 303);
    assert.equal(step1.headers.get("location"), "/setup?step=2");

    // Step 2: Payment Options & Links (reject unsafe URL first, then save valid Square + Venmo + Zelle)
    const badPay = await send("/setup/step/2", {
      method: "POST",
      cookie,
      form: {
        pm_count: "1",
        pm_type_0: "custom",
        pm_label_0: "Evil",
        pm_url_0: "javascript:alert(1)",
        payment_instructions: "Pay here",
      },
    });
    assert.equal(badPay.status, 400);

    const badInstr = await send("/setup/step/2", {
      method: "POST",
      cookie,
      form: {
        pm_count: "0",
        payment_instructions: "Click javascript:alert(document.cookie) to pay",
      },
    });
    assert.equal(badInstr.status, 400);

    const step2 = await send("/setup/step/2", {
      method: "POST",
      cookie,
      form: {
        pm_count: "3",
        pm_type_0: "card_link",
        pm_label_0: "Pay by Square",
        pm_url_0: "https://square.link/u/summitcare",
        pm_instructions_0: "Cards & Apple Pay",
        pm_qr_0: "1",
        pm_type_1: "venmo",
        pm_label_1: "Venmo",
        pm_url_1: "https://venmo.com/u/summitcare",
        pm_instructions_1: "@summitcare",
        pm_qr_1: "1",
        pm_type_2: "zelle",
        pm_label_2: "Zelle",
        pm_instructions_2: "pay@summitcare.example",
        payment_instructions: "0% invoice cut: pay via Square, Venmo, Zelle, check, or cash.",
      },
    });
    assert.equal(step2.status, 303);
    assert.equal(step2.headers.get("location"), "/setup?step=3");

    // Step 3: One-tap trade starter preset + custom service
    const presetRes = await send("/setup/step/3/preset", {
      method: "POST",
      cookie,
      form: { trade: "landscaping" },
    });
    assert.equal(presetRes.status, 303);
    // Idempotent second tap should not duplicate
    await send("/setup/step/3/preset", { method: "POST", cookie, form: { trade: "landscaping" } });

    const customSvc = await send("/setup/step/3/add", {
      method: "POST",
      cookie,
      form: { description: "Hedge Trimming", unit: "job", price: "140.00" },
    });
    assert.equal(customSvc.status, 303);

    const step3View = await send("/setup?step=3", { cookie });
    assert.equal(step3View.status, 200);
    assert.match(step3View.text, /Your saved services \(4\)/);
    assert.match(step3View.text, /Hedge Trimming/);

    const step3Next = await send("/setup/step/3/next", { method: "POST", cookie, form: {} });
    assert.equal(step3Next.status, 303);
    assert.equal(step3Next.headers.get("location"), "/setup?step=4");

    // Step 4: Feature walkthrough
    const step4 = await send("/setup?step=4", { cookie });
    assert.equal(step4.status, 200);
    assert.match(step4.text, /30-second phone quotes/);
    assert.match(step4.text, /1-link customer e-sign/);
    assert.match(step4.text, /0% invoice cut/);
    assert.match(step4.text, /\$19\/month/);
    assert.match(step4.text, /\$149\/year/);

    // Step 5: Complete setup & confirm persisted summary
    const complete = await send("/setup/complete", { method: "POST", cookie, form: {} });
    assert.equal(complete.status, 303);
    assert.equal(complete.headers.get("location"), "/setup?step=5");

    const step5 = await send("/setup?step=5", { cookie });
    assert.equal(step5.status, 200);
    assert.match(step5.text, /Summit Care Pro/);
    assert.match(step5.text, /Pay by Square/);
    assert.match(step5.text, /7\.50?%/);
    assert.match(step5.text, /21 days/);
    assert.match(step5.text, /Create Your First Quote/);

    // Verify new quote form pre-fills Step 1 defaults
    const newQuote = await send("/estimates/new", { cookie });
    assert.equal(newQuote.status, 200);
    assert.match(newQuote.text, /Includes labor and disposal/);
    assert.match(newQuote.text, /value="7\.5"/);

    // Verify logout invalidates session and re-login preserves all settings + re-accessible /setup
    const logout = await send("/logout", { method: "POST", cookie, form: {} });
    assert.equal(logout.status, 303);
    const afterLogout = await send("/setup", { cookie });
    assert.equal(afterLogout.status, 303);
    assert.equal(afterLogout.headers.get("location"), "/login");

    const relogin = await send("/login", { method: "POST", form: { email: "wizard-pro@example.com", password: "strongpassword123" } });
    assert.equal(relogin.status, 303);
    const cookie2 = extractCookie(relogin);
    assert.notEqual(cookie2, cookie, "login must issue a fresh session token");

    const settings = await send("/settings", { cookie: cookie2 });
    assert.equal(settings.status, 200);
    assert.match(settings.text, /Re-open Setup Wizard/);
    assert.match(settings.text, /Summit Care Pro/);
  });

  it("blocks cross-account IDOR across quotes, invoices, clients, and saved services", async () => {
    const sA = await send("/signup", { method: "POST", form: { email: "idor-a@example.com", password: "password1234", business_name: "Biz A" } });
    const sB = await send("/signup", { method: "POST", form: { email: "idor-b@example.com", password: "password1234", business_name: "Biz B" } });
    const cookieA = extractCookie(sA);
    const cookieB = extractCookie(sB);

    // User B creates a client, saved service, quote, and standalone invoice
    await send("/clients", { method: "POST", cookie: cookieB, form: { name: "Secret Client B", phone: "555-999-0000" } });
    const [clientB] = await sql("SELECT id FROM clients WHERE name = $1", ["Secret Client B"]);
    await send("/services", { method: "POST", cookie: cookieB, form: { description: "Secret Service B", unit: "job", price: "300.00" } });
    const [svcB] = await sql("SELECT id FROM saved_items WHERE description = $1", ["Secret Service B"]);
    const estB = (await send("/api/estimates", {
      method: "POST",
      cookie: cookieB,
      json: { customer_name: "B Customer", job_title: "B Job", items: [{ description: "Work", qty: "1", price: "200" }] },
    })).json().estimate;
    await send("/invoices/save", {
      method: "POST",
      cookie: cookieB,
      form: { customer_name: "B Inv Customer", job_title: "B Inv Job", item_description: "Work", item_qty: "1", item_price: "250" },
    });
    const [invB] = await sql("SELECT id FROM invoices WHERE customer_name = $1", ["B Inv Customer"]);

    // User A attempts every cross-account read/write/delete against User B records
    const checks = [
      ["GET", `/api/estimates/${estB.id}`],
      ["PATCH", `/api/estimates/${estB.id}`, { json: { job_title: "Hacked" } }],
      ["POST", `/api/estimates/${estB.id}/convert`, { json: {} }],
      ["DELETE", `/api/estimates/${estB.id}`],
      ["GET", `/estimates/${estB.id}`],
      ["POST", `/estimates/${estB.id}/duplicate`, { form: {} }],
      ["POST", `/estimates/${estB.id}/delete`, { form: { confirm_delete: "1" } }],
      ["GET", `/api/invoices/${invB.id}`],
      ["POST", `/api/invoices/${invB.id}/mark-paid`, { json: {} }],
      ["GET", `/invoices/${invB.id}`],
      ["POST", `/invoices/${invB.id}/delete`, { form: { confirm_delete: "1" } }],
      ["GET", `/clients/${clientB.id}/edit`],
      ["POST", `/clients/${clientB.id}/edit`, { form: { name: "Hacked" } }],
      ["POST", `/clients/${clientB.id}/delete`, { form: {} }],
      ["POST", `/services/${svcB.id}/edit`, { form: { description: "Hacked", price: "1" } }],
      ["POST", `/services/${svcB.id}/delete`, { form: {} }],
      ["POST", `/settings/saved-items/${svcB.id}/delete`, { form: {} }],
      ["POST", `/setup/step/3/delete/${svcB.id}`, { form: {} }],
    ];
    for (const [method, path, extra] of checks) {
      const r = await send(path, { method, cookie: cookieA, ...(extra || {}) });
      assert.equal(r.status, 404, `IDOR ${method} ${path} should return 404, got ${r.status}`);
    }

    // User A also cannot attach User B client_id to User A estimate
    const crossClientEst = await send("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: { customer_name: "A Cust", client_id: clientB.id, items: [{ description: "A", qty: "1", price: "50" }] },
    });
    assert.equal(crossClientEst.status, 201);
    assert.equal(crossClientEst.json().estimate.client_id, null, "foreign client_id must be ignored/null");
  });

  it("enforces session regeneration on login, security headers, CSRF, XSS escaping, compression, and bounded rate limits", async () => {
    const s = await send("/signup", { method: "POST", https: true, form: { email: "sec@example.com", password: "password1234", business_name: "<script>alert(1)</script> Co" } });
    assert.equal(s.status, 303);
    assert.equal(s.headers.get("location"), "/setup?step=1");
    assert.doesNotMatch(s.text, /<script>alert\(1\)<\/script>/);
    const oldCookie = extractCookie(s);
    const setCookie = s.headers.get("set-cookie") || "";
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.match(setCookie, /Secure/i);

    // Security headers on HTTPS
    assert.equal(s.headers.get("x-frame-options"), "DENY");
    assert.equal(s.headers.get("x-content-type-options"), "nosniff");
    assert.equal(s.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.ok(s.headers.get("content-security-policy"));
    assert.match(s.headers.get("strict-transport-security") || "", /max-age=31536000/);

    // Session regeneration on login invalidates old session token in DB
    const relogin = await send("/login", { method: "POST", cookie: oldCookie, form: { email: "sec@example.com", password: "password1234" } });
    assert.equal(relogin.status, 303);
    const newCookie = extractCookie(relogin);
    assert.notEqual(newCookie, oldCookie);
    const oldStillWorks = await send("/setup", { cookie: oldCookie });
    assert.equal(oldStillWorks.status, 303, "old session token must be invalidated after login regeneration");
    assert.equal(oldStillWorks.headers.get("location"), "/login");

    // Cross-site CSRF blocked with 403
    const csrfRes = await send("/setup/step/1", {
      method: "POST",
      cookie: newCookie,
      headers: { "sec-fetch-site": "cross-site", origin: "https://evil.example" },
      form: { business_name: "Pwned" },
    });
    assert.equal(csrfRes.status, 403);

    // Gzip and Brotli compression + static caching
    const brRes = await send("/styles.css", { headers: { "accept-encoding": "br, gzip" } });
    assert.equal(brRes.status, 200);
    assert.equal(brRes.headers.get("content-encoding"), "br");
    assert.match(brRes.headers.get("cache-control") || "", /max-age=3600/);
    assert.ok(brRes.headers.get("etag"));
    assert.ok(brotliDecompressSync(brRes.buf).toString("utf8").includes("wizard-shell"));

    const gzRes = await send("/", { headers: { "accept-encoding": "gzip" } });
    assert.equal(gzRes.status, 200);
    assert.equal(gzRes.headers.get("content-encoding"), "gzip");
    assert.ok(gunzipSync(gzRes.buf).toString("utf8").includes("KovaQuote"));

    // Memory-bounded rate limiter under 12,000 unique keys never exceeds MAX_RATE_LIMIT_BUCKETS
    process.env.KOVAQUOTE_TEST_RATELIMIT = "1";
    clearRateLimits();
    for (let i = 0; i < 12000; i++) {
      checkRateLimit("flood:" + i, { max: 5, windowMs: 60_000 });
    }
    const stats = getRateLimitStats();
    assert.ok(stats.size <= MAX_RATE_LIMIT_BUCKETS, `bucket map size ${stats.size} must stay <= ${MAX_RATE_LIMIT_BUCKETS}`);
    clearRateLimits();
    delete process.env.KOVAQUOTE_TEST_RATELIMIT;
  });

  it("enforces body size limit (413), unsafe payment_instructions rejection on quotes/invoices, public token GET rate limit, and Stripe webhook signature", async () => {
    const s = await send("/signup", { method: "POST", form: { email: "hardening@example.com", password: "password1234", business_name: "Hardening Co" } });
    const cookie = extractCookie(s);

    // 1. Oversized POST body -> 413
    const hugeRes = await send("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: "Big", notes: "A".repeat(300_000), items: [{ description: "X", qty: "1", price: "10" }] },
    });
    assert.equal(hugeRes.status, 413);

    // 2. Reject javascript: / data: in quote & invoice payment_instructions
    const badQuotePay = await send("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: "Cust", payment_instructions: "javascript:alert(1)", items: [{ description: "X", qty: "1", price: "10" }] },
    });
    assert.equal(badQuotePay.status, 400);

    const badInvPay = await send("/invoices/save", {
      method: "POST",
      cookie,
      form: { customer_name: "Cust", payment_instructions: "data:text/html,<script>alert(1)</script>", item_description: "X", item_qty: "1", item_price: "10" },
    });
    assert.equal(badInvPay.status, 400);

    // 3. Stripe webhook rejects missing/forged signature
    const prevWh = process.env.STRIPE_WEBHOOK_SECRET;
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret_12345";
    try {
      const whRes = await send("/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "t=123,v1=forgedsig" },
        json: { id: "evt_fake", type: "checkout.session.completed" },
      });
      assert.ok(whRes.status === 400 || whRes.status === 503, `forged webhook must be rejected (400/503), got ${whRes.status}`);
    } finally {
      if (prevWh === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = prevWh;
    }

    // 4. Public token GET rate limiting returns 429 after burst
    const est = (await send("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: "Pub", items: [{ description: "X", qty: "1", price: "50" }] },
    })).json().estimate;
    process.env.KOVAQUOTE_TEST_RATELIMIT = "1";
    clearRateLimits();
    try {
      let saw429 = false;
      for (let i = 0; i < 125; i++) {
        const r = await send("/e/" + est.share_token, { headers: { "x-forwarded-for": "203.0.113.99" } });
        if (r.status === 429) {
          saw429 = true;
          break;
        }
      }
      assert.ok(saw429, "public /e/:token GET must rate limit excessive bursts with 429");
    } finally {
      clearRateLimits();
      delete process.env.KOVAQUOTE_TEST_RATELIMIT;
    }
  });
});
