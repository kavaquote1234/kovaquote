import { describe, it, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";
process.env.OWNER_DASHBOARD_KEY = "test-owner-passcode-1234567890-abcdef";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";

function makeReq(path, { method = "GET", cookie = "", json, form, headers: extra = {} } = {}) {
  const headers = new Headers({ host: "kovaquote.test", origin: "http://kovaquote.test", ...extra });
  if (cookie) headers.set("cookie", cookie);
  if (method !== "GET" && method !== "HEAD" && !headers.has("sec-fetch-site")) headers.set("sec-fetch-site", "same-origin");
  let body;
  if (json !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    headers.set("content-type", "application/x-www-form-urlencoded");
    body = new URLSearchParams(form).toString();
  }
  return new Request("http://kovaquote.test" + path, { method, headers, body });
}

async function send(path, opts) {
  const res = await handleRequest(makeReq(path, opts));
  const text = await res.text();
  return { status: res.status, headers: res.headers, text };
}

function cookieOf(res) {
  const m = (res.headers.get("set-cookie") || "").match(/kq_session=[^;]+/);
  return m ? m[0] : "";
}

async function signup(email, extra = {}) {
  const res = await send("/signup", { method: "POST", form: { email, password: "strongpassword123", business_name: "Gen Co", ...extra } });
  return { res, cookie: cookieOf(res) };
}

after(async () => { await closeLocalDb(); });

const TRADES = ["plumbing", "electrical", "hvac", "landscaping", "pressure-washing", "painting", "roofing", "handyman", "cleaning", "tree-service"];

describe("free quote generator and public footer", () => {
  it("serves the builder, trade pages, sitemap entries, and redirects /demo", async () => {
    const page = await send("/free-quote-generator");
    assert.equal(page.status, 200);
    assert.match(page.text, /Free quote generator/);
    assert.match(page.text, /Sample \/ example data/);
    assert.match(page.text, /Send this quote as a live e-sign link \(free, no card\)/);
    assert.match(page.text, /\/signup\?from=generator&amp;utm_source=site&amp;utm_medium=generator/);
    assert.match(page.text, /Print or save PDF/);
    assert.match(page.text, /src="\/generator\.js"/);
    assert.doesNotMatch(page.text, /<script>(?![\s\S]*application)/);
    const titles = new Set();
    const descs = new Set();
    titles.add((page.text.match(/<title>([^<]+)<\/title>/) || [])[1]);
    descs.add((page.text.match(/name="description" content="([^"]+)"/) || [])[1]);
    for (const trade of TRADES) {
      const t = await send("/free-quote-generator/" + trade);
      assert.equal(t.status, 200, trade);
      assert.match(t.text, /Sample \/ example data/);
      titles.add((t.text.match(/<title>([^<]+)<\/title>/) || [])[1]);
      descs.add((t.text.match(/name="description" content="([^"]+)"/) || [])[1]);
    }
    assert.equal(titles.size, 11);
    assert.equal(descs.size, 11);
    const missing = await send("/free-quote-generator/not-a-trade");
    assert.equal(missing.status, 404);
    const demo = await send("/demo");
    assert.equal(demo.status, 301);
    assert.equal(demo.headers.get("location"), "/free-quote-generator");
    const sitemap = await send("/sitemap.xml");
    assert.match(sitemap.text, /\/free-quote-generator<\/loc>/);
    for (const trade of TRADES) assert.match(sitemap.text, new RegExp("/free-quote-generator/" + trade + "</loc>"));
  });

  it("links the builder from the homepage and each quote template", async () => {
    const home = await send("/");
    assert.match(home.text, /Try the quote builder without signing up/);
    assert.match(home.text, /href="\/free-quote-generator"/);
    for (const trade of TRADES) {
      const tpl = await send("/quote-templates/" + trade);
      assert.match(tpl.text, /Make your own version of this quote/);
      assert.match(tpl.text, new RegExp("href=\"/free-quote-generator/" + trade + "\""));
    }
  });

  it("offers the carried draft on setup and the dashboard, and sends logged-in visitors to the prefilled form", async () => {
    const { cookie } = await signup("carry-gen@example.com");
    const setup = await send("/setup?step=1", { cookie });
    assert.match(setup.text, /data-generator-draft-offer/);
    assert.match(setup.text, /Open your quote builder draft/);
    const step5 = await send("/setup?step=5", { cookie });
    assert.match(step5.text, /data-generator-first-quote/);
    const dash = await send("/", { cookie });
    assert.match(dash.text, /data-generator-draft-dashboard/);
    const gen = await send("/free-quote-generator", { cookie });
    assert.match(gen.text, /href="\/estimates\/new\?from=generator"/);
    const form = await send("/estimates/new?from=generator", { cookie });
    assert.equal(form.status, 200);
    assert.match(form.text, /data-estimate-form/);
    const app = await send("/app.js");
    assert.match(app.text, /kq_generator_draft/);
    assert.match(app.text, /from=generator/);
  });

  it("shows the built-with footer only on free-plan public quotes and invoices", async () => {
    const { cookie } = await signup("footer-free@example.com");
    const created = await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Job", item_description: "Work", item_qty: "1", item_price: "40" } });
    const id = (created.headers.get("location") || "").match(/\/estimates\/(\d+)/)?.[1];
    await send("/estimates/" + id + "/send", { method: "POST", cookie, form: {} });
    const est = (await sql("SELECT share_token FROM estimates WHERE id = $1", [id]))[0];
    const pub = await send("/e/" + est.share_token);
    assert.match(pub.text, /Built with KovaQuote\. Send clean quotes from your phone, free for 5 a month\./);
    assert.match(pub.text, /utm_source=product/);
    assert.match(pub.text, /utm_medium=quote_footer/);
    assert.match(pub.text, /public-brand/);
    const alias = await send("/q/" + est.share_token);
    assert.match(alias.text, /Built with KovaQuote/);
    const invCreated = await send("/invoices/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Invoice job", item_description: "Work", item_qty: "1", item_price: "40" } });
    const invId = (invCreated.headers.get("location") || "").match(/\/invoices\/(\d+)/)?.[1];
    const inv = (await sql("SELECT share_token FROM invoices WHERE id = $1", [invId]))[0];
    const pubInv = await send("/i/" + inv.share_token);
    assert.match(pubInv.text, /Built with KovaQuote/);

    await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", ["footer-free@example.com"]);
    const paidEst = await send("/e/" + est.share_token);
    assert.doesNotMatch(paidEst.text, /Built with KovaQuote/);
    const paidInv = await send("/i/" + inv.share_token);
    assert.doesNotMatch(paidInv.text, /Built with KovaQuote/);
  });

  it("records generator and quote-footer UTMs and labels test accounts", async () => {
    const view = await send("/api/t", { method: "POST", headers: { "user-agent": "Mozilla/5.0 KovaQuoteTest" }, json: { type: "pageview", sid: "sid-gen-1", vid: "vid-gen-1", pvk: "pvk-gen-1", path: "/free-quote-generator", utm_source: "product", utm_medium: "quote_footer", utm_campaign: "plg" } });
    assert.ok(view.status === 204 || view.status === 200, String(view.status));
    const view2 = await send("/api/t", { method: "POST", headers: { "user-agent": "Mozilla/5.0 KovaQuoteTest" }, json: { type: "pageview", sid: "sid-gen-2", vid: "vid-gen-2", pvk: "pvk-gen-2", path: "/signup", utm_source: "site", utm_medium: "generator" } });
    assert.ok(view2.status === 204 || view2.status === 200, String(view2.status));
    await signup("real-owner-count@example.com");
    await signup("qa-marked@example.invalid");

    const login = await send("/owner/login", { method: "POST", form: { passcode: process.env.OWNER_DASHBOARD_KEY } });
    const ownerCookie = (login.headers.get("set-cookie") || "").match(/kq_owner_session=[^;]+/)?.[0] || "";
    assert.ok(ownerCookie);
    const overview = await send("/api/owner/overview?range=all", { cookie: ownerCookie });
    assert.equal(overview.status, 200);
    const data = JSON.parse(overview.text);
    const utms = data.acquisition?.utms || data.utms || [];
    const blob = JSON.stringify(data);
    assert.match(blob, /quote_footer/);
    assert.match(blob, /generator/);
    const testUser = (data.users || []).find((u) => u.email === "qa-marked@example.invalid");
    const realUser = (data.users || []).find((u) => u.email === "real-owner-count@example.com");
    assert.equal(testUser?.isTest, true);
    assert.equal(realUser?.isTest, false);
    assert.ok(Number(data.kpis.testSignups) >= 1);
    const counted = await sql("SELECT COUNT(*)::int AS n FROM users WHERE lower(email) NOT LIKE '%@example.invalid' AND lower(email) NOT LIKE '%.invalid'");
    assert.equal(Number(data.kpis.totalSignups), Number(counted[0].n));
  });
});
