import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { isTestEmail, isInternalUtm, classifyOriginalSource } from "../src/lib/accountFilter.js";
import { buildExcludedAccountSets, filterStripeData, getOwnerOverview } from "../src/lib/ownerData.js";
import { SEO_PAGES } from "../src/views/marketing/seoPagesData.js";
import { renderMarkdownSafe } from "../src/views/marketing/seoContent.js";

process.env.NODE_ENV = "test";
process.env.OWNER_DASHBOARD_KEY = "test-owner-passcode-kb7";

const BASE = "http://localhost:3000";

async function send(path, { method = "GET", headers = {}, json, form, cookie } = {}) {
  const h = new Headers(headers);
  if (cookie) h.set("cookie", cookie);
  let body;
  if (json !== undefined) {
    h.set("content-type", "application/json");
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    h.set("content-type", "application/x-www-form-urlencoded");
    body = new URLSearchParams(form).toString();
  }
  const res = await handleRequest(new Request(BASE + path, { method, headers: h, body }));
  return { status: res.status, headers: res.headers, text: await res.text() };
}

async function signup(email, extraForm = {}, query = "", headers = {}) {
  const res = await send("/signup" + query, {
    method: "POST",
    headers,
    form: {
      email,
      password: "Password123!",
      business_name: "Test Trade Co",
      ...extraForm,
    },
  });
  const cookie = (res.headers.get("set-cookie") || "").match(/kq_session=[^;]+/)?.[0] || "";
  return { res, cookie };
}

async function ownerCookie() {
  const login = await send("/owner/login", {
    method: "POST",
    form: { passcode: process.env.OWNER_DASHBOARD_KEY },
  });
  return (login.headers.get("set-cookie") || "").match(/kq_owner_session=[^;]+/)?.[0] || "";
}

describe("KB-7: Owner exclusions, Attribution, SEO pages, Funnel & Upgrade prompts", () => {
  after(async () => {
    await closeLocalDb();
  });

  it("1. classifies test domains (exact + subdomain) and excludes internal/test accounts from DB and Stripe metrics", async () => {
    assert.equal(isTestEmail("a@example.com"), true);
    assert.equal(isTestEmail("a@sub.example.com"), true);
    assert.equal(isTestEmail("a@kovaquote.com"), true);
    assert.equal(isTestEmail("a@qa.kovaquote.com"), true);
    assert.equal(isTestEmail("a@mail.grokbot.com"), true);
    assert.equal(isTestEmail("a@x.mail.grokbot.com"), true);
    assert.equal(isTestEmail("a@foo.invalid"), true);
    assert.equal(isTestEmail("owner@northstarplumbing.org"), false);
    assert.equal(isTestEmail("owner@myexample.com"), false);

    // Create a real user, a test-domain user, and an internal user (id <= 10 backdated before cutoff)
    const real = await signup("real-plumber@northstarplumbing.org");
    const testDom = await signup("bot@mail.grokbot.com");
    const kqDom = await signup("check@sub.kovaquote.com");
    const internal = await signup("early-team@oakridgecraft.org");

    const internalRows = await sql("SELECT id FROM users WHERE email = $1", ["early-team@oakridgecraft.org"]);
    const internalId = internalRows[0].id;
    assert.ok(internalId <= 10);
    // Fresh account created after cutoff is NOT flagged internal
    const beforeFlag = await sql("SELECT is_internal FROM users WHERE id = $1", [internalId]);
    assert.equal(beforeFlag[0].is_internal, false);

    // Backdate created_at before 2026-12-26 UTC and re-run migration UPDATE idempotently
    await sql("UPDATE users SET created_at = TIMESTAMPTZ '2025-12-20T00:00:00Z' WHERE id = $1", [internalId]);
    await sql("UPDATE users SET is_internal = TRUE WHERE id BETWEEN 1 AND 10 AND created_at < TIMESTAMPTZ '2026-12-26T00:00:00Z'");
    const afterFlag = await sql("SELECT is_internal FROM users WHERE id = $1", [internalId]);
    assert.equal(afterFlag[0].is_internal, true);

    // Real user stays non-internal even though id <= 10
    const realRows = await sql("SELECT id, is_internal FROM users WHERE email = $1", ["real-plumber@northstarplumbing.org"]);
    assert.equal(realRows[0].is_internal, false);

    // Create estimates for both real and excluded users
    const eReal = await send("/api/estimates", {
      method: "POST",
      cookie: real.cookie,
      json: { customer_name: "Alice", title: "Sink repair", items: [{ description: "Valve swap", qty: "1", unit: "job", price: "250.00" }] },
    });
    assert.equal(eReal.status, 201);
    const eTest = await send("/api/estimates", {
      method: "POST",
      cookie: testDom.cookie,
      json: { customer_name: "Bot", title: "QA quote", items: [{ description: "Test line", qty: "1", unit: "job", price: "999.00" }] },
    });
    assert.equal(eTest.status, 201);
    const eInt = await send("/api/estimates", {
      method: "POST",
      cookie: internal.cookie,
      json: { customer_name: "Internal", title: "Internal quote", items: [{ description: "Internal line", qty: "1", unit: "job", price: "888.00" }] },
    });
    assert.equal(eInt.status, 201);

    const data = await getOwnerOverview("all");
    assert.equal(data.kpis.totalSignups, 1);
    assert.equal(data.kpis.internalSignups, 1);
    assert.equal(data.kpis.testSignups, 3);
    assert.equal(data.product.totalEstimates, 1);
    assert.equal(data.product.totalQuotedCents, 25000);

    // Stripe filtering by metadata.user_id, client_reference_id, DB email, and test domain
    const excludedSets = buildExcludedAccountSets([
      { id: internalId, email: "early-team@oakridgecraft.org", stripe_customer_id: "cus_int", stripe_subscription_id: "sub_int" },
    ]);
    const stripeFiltered = filterStripeData(
      {
        subscriptions: [
          { id: "sub_int", status: "active", customer: "cus_int", items: { data: [{ price: { unit_amount: 1900, recurring: { interval: "month" } }, quantity: 1 }] } },
          { id: "sub_real", status: "active", customer: "cus_real", items: { data: [{ price: { unit_amount: 1900, recurring: { interval: "month" } }, quantity: 1 }] } },
        ],
        checkouts: [
          { id: "cs_int", status: "complete", client_reference_id: String(internalId), amount_total: 1900 },
          { id: "cs_meta", status: "complete", metadata: { user_id: String(internalId) }, amount_total: 1900 },
          { id: "cs_test", status: "complete", customer_details: { email: "qa@kovaquote.com" }, amount_total: 1900 },
          { id: "cs_real", status: "complete", customer_details: { email: "real-plumber@northstarplumbing.org" }, amount_total: 1900 },
        ],
        invoices: [
          { id: "in_int", customer: "cus_int", amount_paid: 1900 },
          { id: "in_test", customer_email: "bot@mail.grokbot.com", amount_paid: 1900 },
          { id: "in_real", customer: "cus_real", customer_email: "real-plumber@northstarplumbing.org", amount_paid: 1900 },
        ],
      },
      excludedSets,
    );
    assert.equal(stripeFiltered.activeSubscriptions, 1);
    assert.equal(stripeFiltered.checkoutsStarted, 1);
    assert.equal(stripeFiltered.totalRevenueCents, 1900);

    // QA UA and header are ignored by analytics
    const qaRes = await send("/api/t", {
      method: "POST",
      headers: { "user-agent": "Mozilla/5.0 KovaQuoteQA/1.0" },
      json: { type: "pageview", sid: "sid-qa-1", vid: "vid-qa-1", pvk: "pvk-qa-1", path: "/pricing" },
    });
    assert.equal(qaRes.status, 204);
    const qaRows = await sql("SELECT COUNT(*)::int AS n FROM analytics_sessions WHERE session_id = 'sid-qa-1'");
    assert.equal(qaRows[0].n, 0);

    const qaHdrRes = await send("/api/t", {
      method: "POST",
      headers: { "user-agent": "Mozilla/5.0 RealBrowser", "x-kovaquote-qa": "1" },
      json: { type: "pageview", sid: "sid-qa-2", vid: "vid-qa-2", pvk: "pvk-qa-2", path: "/pricing" },
    });
    assert.equal(qaHdrRes.status, 204);
    const qaRows2 = await sql("SELECT COUNT(*)::int AS n FROM analytics_sessions WHERE session_id = 'sid-qa-2'");
    assert.equal(qaRows2[0].n, 0);
  });

  it("2. preserves original external source across internal links and treats quote_footer as real acquisition", async () => {
    assert.equal(isInternalUtm("site", "generator"), true);
    assert.equal(isInternalUtm("seo", "content"), true);
    assert.equal(isInternalUtm("product", "quote_footer"), false);
    assert.equal(isInternalUtm("reddit", "social"), false);
    assert.equal(classifyOriginalSource({ utm_source: "product", utm_medium: "quote_footer" }), "product / quote_footer");

    // Visitor arrives from Google on an SEO guide, navigates to generator with seo UTM, then signs up with site/generator UTM
    const ua = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36" };
    await send("/api/t", {
      method: "POST",
      headers: ua,
      json: {
        type: "pageview",
        sid: "sid-seo-flow",
        vid: "vid-seo-flow",
        pvk: "pvk-seo-1",
        path: "/guides/how-to-write-an-estimate",
        ref: "https://www.google.com/search?q=how+to+write+an+estimate",
      },
    });
    await send("/api/t", {
      method: "POST",
      headers: ua,
      json: {
        type: "pageview",
        sid: "sid-seo-flow",
        vid: "vid-seo-flow",
        pvk: "pvk-seo-2",
        path: "/free-quote-generator",
        utm_source: "seo",
        utm_medium: "content",
        utm_campaign: "how-to-write-an-estimate",
        first_ref: "google.com",
      },
    });
    const sessRow = (await sql("SELECT utm_source, referrer_host, internal_source FROM analytics_sessions WHERE session_id = 'sid-seo-flow'"))[0];
    assert.equal(sessRow.utm_source, "");
    assert.equal(sessRow.referrer_host, "google.com");
    assert.equal(sessRow.internal_source, "seo:how-to-write-an-estimate");

    // Signup with internal URL query should preserve first-touch referrer_host & landing_path and store internal steps separately
    await signup(
      "seo-lead@pinecrestclean.org",
      {
        referrer_host: "google.com",
        landing_path: "/guides/how-to-write-an-estimate",
        internal_steps: JSON.stringify(["guides:how-to-write-an-estimate", "generator"]),
        kq_sid: "sid-seo-flow",
      },
      "?from=generator&utm_source=site&utm_medium=generator",
    );
    const u1 = (await sql("SELECT utm_source, referrer_host, landing_path, internal_source, internal_steps_json FROM users WHERE email = $1", ["seo-lead@pinecrestclean.org"]))[0];
    assert.equal(u1.utm_source, "");
    assert.equal(u1.referrer_host, "google.com");
    assert.equal(u1.landing_path, "/guides/how-to-write-an-estimate");
    assert.ok(u1.internal_steps_json.includes("generator"));

    // Quote footer UTM IS preserved as real acquisition source
    await signup(
      "footer-lead@pinecrestclean.org",
      {},
      "?utm_source=product&utm_medium=quote_footer&utm_campaign=plg",
    );
    const u2 = (await sql("SELECT utm_source, utm_medium, utm_campaign FROM users WHERE email = $1", ["footer-lead@pinecrestclean.org"]))[0];
    assert.equal(u2.utm_source, "product");
    assert.equal(u2.utm_medium, "quote_footer");
    assert.equal(u2.utm_campaign, "plg");
  });

  it("3. serves all 25 SEO pages, /guides & /templates indexes, fixes Joist, verifies Jobber, and resolves every internal link", async () => {
    assert.equal(SEO_PAGES.length, 25);

    // Safe Markdown escaping check
    const safeHtml = renderMarkdownSafe('# Dup H1\n\n<script>alert(1)</script> [bad](javascript:alert(1))');
    assert.ok(!safeHtml.includes("<script>"));
    assert.ok(!safeHtml.includes("javascript:"));
    assert.ok(!safeHtml.includes("<h1>"));

    // Check /guides and /templates indexes
    const guidesIdx = await send("/guides");
    assert.equal(guidesIdx.status, 200);
    assert.ok(guidesIdx.text.includes("/guides/how-to-write-an-estimate"));
    assert.ok(guidesIdx.text.includes("/guides/how-to-price-handyman-jobs"));

    const templatesIdx = await send("/templates");
    assert.equal(templatesIdx.status, 200);
    assert.ok(templatesIdx.text.includes("/templates/auto-detailing-estimate"));
    assert.ok(templatesIdx.text.includes("/templates/handyman-invoice"));

    // Footer includes /guides and /templates
    assert.ok(guidesIdx.text.includes('href="/guides"'));
    assert.ok(guidesIdx.text.includes('href="/templates"'));

    // Verify all 25 pages: HTTP 200, single <h1>, meta description, table wrapper, and every internal link resolves
    const internalLinks = new Set();
    for (const page of SEO_PAGES) {
      const res = await send(page.path);
      assert.equal(res.status, 200, `Expected 200 for ${page.path}`);
      const h1Matches = res.text.match(/<h1\b/g) || [];
      assert.equal(h1Matches.length, 1, `Expected exactly 1 <h1> on ${page.path}, found ${h1Matches.length}`);
      assert.ok(res.text.includes(page.h1), `Missing H1 text on ${page.path}`);
      if (res.text.includes("<table")) {
        assert.ok(res.text.includes("seo-table-wrap"), `Missing scrollable table wrapper on ${page.path}`);
      }
      for (const m of page.body.matchAll(/\[[^\]]+\]\((\/[^)#?]+)/g)) {
        internalLinks.add(m[1]);
      }
    }

    for (const linkPath of internalLinks) {
      const lr = await send(linkPath);
      assert.equal(lr.status, 200, `Broken internal link in SEO content: ${linkPath} -> ${lr.status}`);
    }

    // Sitemap contains /guides, /templates, and all 25 pages
    const sm = await send("/sitemap.xml");
    assert.equal(sm.status, 200);
    assert.ok(sm.text.includes("<loc>https://kovaquote.com/guides</loc>") || sm.text.includes("/guides</loc>"));
    assert.ok(sm.text.includes("/templates</loc>"));
    for (const page of SEO_PAGES) {
      assert.ok(sm.text.includes(`${page.path}</loc>`), `Missing ${page.path} in sitemap.xml`);
    }

    // Cross-links on matching industry, quote-templates, and /switch pages
    const cleanInd = await send("/industries/cleaning");
    assert.ok(cleanInd.text.includes("/guides/how-to-price-house-cleaning-jobs"));
    assert.ok(cleanInd.text.includes("/templates/house-cleaning-invoice"));

    const handymanQt = await send("/quote-templates/handyman");
    assert.ok(handymanQt.text.includes("/guides/how-to-price-handyman-jobs"));
    assert.ok(handymanQt.text.includes("/templates/handyman-invoice"));

    const switchPage = await send("/switch");
    assert.ok(switchPage.text.includes("/compare/housecall-pro-alternative"));
    assert.ok(switchPage.text.includes("/compare/markate-alternative"));

    // Joist fix: Basics (not Starter) and Run at $100/mo (not $10 to $32/month)
    const joist = await send("/compare/joist");
    assert.equal(joist.status, 200);
    assert.ok(joist.text.includes("Basics at $10 / mo"));
    assert.ok(joist.text.includes("Run ($100/mo regular)"));
    assert.ok(!joist.text.includes("Starter at $10"));
    assert.ok(!joist.text.includes("$10 to $32/month"));
    assert.ok(!joist.text.includes("$10–$32/mo"));

    // Jobber check: Core $49/month monthly, $29/month annually
    const jobber = await send("/compare/jobber");
    assert.equal(jobber.status, 200);
    assert.ok(jobber.text.includes("$49 / month (Core monthly)"));
    assert.ok(jobber.text.includes("$29 / month billed annually"));
  });

  it("4. tracks source-split funnel and renders 4-of-5 and 5-of-5 upgrade prompts with cta_upgrade tracking", async () => {
    const ua = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" };
    // Full generator -> signup -> first estimate sent -> upgrade click flow for a real visitor from reddit
    await send("/api/t", {
      method: "POST",
      headers: ua,
      json: {
        type: "pageview",
        sid: "sid-funnel-r",
        vid: "vid-funnel-r",
        pvk: "pvk-fr-1",
        path: "/free-quote-generator/handyman",
        utm_source: "reddit",
        utm_medium: "post",
      },
    });
    await send("/api/t", {
      method: "POST",
      headers: ua,
      json: { type: "event", sid: "sid-funnel-r", vid: "vid-funnel-r", path: "/free-quote-generator/handyman", name: "generator_draft_started", label: "handyman" },
    });
    await send("/api/t", {
      method: "POST",
      headers: ua,
      json: { type: "event", sid: "sid-funnel-r", vid: "vid-funnel-r", path: "/free-quote-generator/handyman", name: "generator_send_clicked", label: "handyman" },
    });
    await send("/api/t", {
      method: "POST",
      headers: ua,
      json: { type: "pageview", sid: "sid-funnel-r", vid: "vid-funnel-r", pvk: "pvk-fr-2", path: "/signup", first_utm_source: "reddit", first_utm_medium: "post" },
    });

    const lead = await signup("reddit-lead@cedarhandyman.org", {
      utm_source: "reddit",
      utm_medium: "post",
      kq_sid: "sid-funnel-r",
    });

    // Create 4 estimates (send 1st) and verify the 4-of-5 upgrade prompt appears
    let firstId = null;
    for (let i = 1; i <= 4; i++) {
      const cr = await send("/api/estimates", {
        method: "POST",
        cookie: lead.cookie,
        json: {
          customer_name: "Client " + i,
          title: "Job " + i,
          items: [{ description: "Labor", qty: "1", unit: "hr", price: "150.00" }],
        },
      });
      assert.equal(cr.status, 201);
      if (i === 1) firstId = JSON.parse(cr.text).estimate.id;
    }
    const sentRes = await send(`/api/estimates/${firstId}/send`, { method: "POST", cookie: lead.cookie, json: { channel: "sms" } });
    assert.equal(sentRes.status, 200);

    const dash4 = await send("/", { cookie: lead.cookie });
    assert.equal(dash4.status, 200);
    assert.ok(dash4.text.includes("4 of 5 estimates used this month (1 left)"));
    assert.match(dash4.text, /data-track="cta_upgrade"/);

    // Create 5th estimate -> limit-reached banner and /estimates/new limit page both have tracked upgrade CTA
    const cr5 = await send("/api/estimates", {
      method: "POST",
      cookie: lead.cookie,
      json: {
        customer_name: "Client 5",
        title: "Job 5",
        items: [{ description: "Labor", qty: "1", unit: "hr", price: "150.00" }],
      },
    });
    assert.equal(cr5.status, 201);
    const dash5 = await send("/", { cookie: lead.cookie });
    assert.match(dash5.text, /You have used all 5 free estimates this month/);
    assert.match(dash5.text, /data-track="cta_upgrade"/);

    const limitPage = await send("/estimates/new", { cookie: lead.cookie });
    assert.match(limitPage.text, /Free plan limit reached/);
    assert.match(limitPage.text, /data-track="cta_upgrade"/);

    // Track an upgrade click event
    await send("/api/t", {
      method: "POST",
      headers: ua,
      cookie: lead.cookie,
      json: { type: "event", sid: "sid-funnel-r", vid: "vid-funnel-r", path: "/", name: "cta_upgrade", label: "Upgrade plan" },
    });

    const cookie = await ownerCookie();
    const overviewRes = await send("/api/owner/overview?range=all", { cookie });
    assert.equal(overviewRes.status, 200);
    const data = JSON.parse(overviewRes.text);
    const redditRow = (data.funnelBySource || []).find((r) => r.source === "reddit / post");
    assert.ok(redditRow, "Expected reddit / post row in funnelBySource");
    assert.equal(redditRow.generatorVisits, 1);
    assert.equal(redditRow.generatorDraftsStarted, 1);
    assert.equal(redditRow.generatorSendClicks, 1);
    assert.equal(redditRow.signupPageViews, 1);
    assert.equal(redditRow.signups, 1);
    assert.equal(redditRow.firstEstimateSent, 1);
    assert.ok(redditRow.upgradeClicks >= 1);
  });
});
