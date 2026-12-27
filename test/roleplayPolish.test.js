
import { after, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { computeDocumentTotals, formatTaxPercent, parseTaxPercentToBps } from "../src/lib/money.js";
import { validateLogoBytes } from "../src/lib/logo.js";
import { TRADE_STARTER_PRESETS } from "../src/lib/store.js";

function makeReq(path, { method = "GET", cookie = "", json, form, headers: extra = {}, raw, contentType } = {}) {
  const headers = new Headers({ host: "kovaquote.test", origin: "http://kovaquote.test", ...extra });
  if (cookie) headers.set("cookie", cookie);
  if (method !== "GET" && method !== "HEAD" && !headers.has("sec-fetch-site")) headers.set("sec-fetch-site", "same-origin");
  let body;
  if (raw !== undefined) {
    headers.set("content-type", contentType || "application/octet-stream");
    body = raw;
  } else if (json !== undefined) {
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
  return { status: res.status, headers: res.headers, text, json: () => JSON.parse(text) };
}

function cookieOf(res) {
  const m = (res.headers.get("set-cookie") || "").match(/kq_session=[^;]+/);
  return m ? m[0] : "";
}

async function signup(email) {
  const res = await send("/signup", { method: "POST", form: { email, password: "strongpassword123", business_name: "Polish Co" } });
  return { res, cookie: cookieOf(res) };
}

after(async () => { await closeLocalDb(); });

describe("Roleplay polish fixes 1-12", () => {
  it("signup uses PRG and shows the recovery code once on setup", async () => {
    const { res, cookie } = await signup("prg@example.com");
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), "/setup?step=1");
    assert.doesNotMatch(res.headers.get("location") || "", /recovery/i);
    const first = await send("/setup?step=1", { cookie });
    assert.equal(first.status, 200);
    assert.match(first.text, /class="recovery-code num">/);
    const second = await send("/setup?step=1", { cookie });
    assert.doesNotMatch(second.text, /class="recovery-code num">/);
    const dup = await send("/signup", { method: "POST", form: { email: "prg@example.com", password: "strongpassword123", business_name: "Polish Co" } });
    assert.equal(dup.status, 303);
    assert.equal(dup.headers.get("location"), "/login?notice=signup");
    assert.equal(cookieOf(dup), "");
  });

  it("keeps telemetry quiet under high volume and returns 204 when throttled", async () => {
    process.env.KOVAQUOTE_TEST_RATELIMIT = "1";
    let saw429 = false;
    let saw204 = false;
    for (let i = 0; i < 320; i++) {
      const res = await send("/api/t", { method: "POST", json: { event: "page_view", path: "/" }, headers: { "x-forwarded-for": "203.0.113.40" } });
      if (res.status === 429) saw429 = true;
      if (res.status === 204) saw204 = true;
      assert.notEqual(res.status, 429);
    }
    delete process.env.KOVAQUOTE_TEST_RATELIMIT;
    assert.equal(saw429, false);
    assert.equal(saw204, true);
  });

  it("prefills terms, payment instructions, and tax on new quote and invoice", async () => {
    const { cookie } = await signup("prefill@example.com");
    await send("/setup/step/1", { method: "POST", cookie, form: { business_name: "Polish Co", default_tax_percent: "8.875", default_terms: "Materials excluded", default_expiry_days: "10", timezone: "America/Chicago" } });
    await send("/setup/step/2", { method: "POST", cookie, form: { payment_instructions: "Pay by Zelle to shop", pm_count: "0" } });
    const quote = await send("/estimates/new", { cookie });
    assert.match(quote.text, /8\.875/);
    assert.match(quote.text, /Materials excluded/);
    assert.match(quote.text, /Pay by Zelle to shop/);
    assert.match(quote.text, /step="0\.001"/);
    const invoice = await send("/invoices/new", { cookie });
    assert.match(invoice.text, /8\.875/);
    assert.match(invoice.text, /Materials excluded/);
    assert.match(invoice.text, /Pay by Zelle to shop/);
    assert.match(invoice.text, /step="0\.001"/);
  });

  it("edits step 1 defaults and timezone from settings", async () => {
    const { cookie } = await signup("settings@example.com");
    const page = await send("/settings", { cookie });
    for (const name of ["default_tax_percent", "default_expiry_days", "default_terms", "service_trade", "business_email", "timezone"]) {
      assert.match(page.text, new RegExp('name="' + name + '"'));
    }
    const saved = await send("/settings", { method: "POST", cookie, form: {
      business_name: "Polish Co",
      business_email: "hello@example.com",
      service_trade: "Roofing",
      default_tax_percent: "8.875",
      default_expiry_days: "21",
      default_terms: "Permit fees extra",
      timezone: "America/Denver",
    } });
    assert.equal(saved.status, 200);
    const rows = await sql("SELECT business_email, service_trade, default_tax_bps, default_expiry_days, default_terms, timezone, timezone_confirmed FROM users WHERE email = $1", ["settings@example.com"]);
    assert.equal(rows[0].business_email, "hello@example.com");
    assert.equal(rows[0].service_trade, "Roofing");
    assert.equal(Number(rows[0].default_tax_bps), 8875);
    assert.equal(Number(rows[0].default_expiry_days), 21);
    assert.equal(rows[0].default_terms, "Permit fees extra");
    assert.equal(rows[0].timezone, "America/Denver");
  });

  it("detects timezone on setup and renders approval time in the saved zone", async () => {
    const { cookie } = await signup("zone@example.com");
    const setup = await send("/setup?step=1", { cookie });
    assert.match(setup.text, /data-detect-timezone/);
    await send("/setup/step/1", { method: "POST", cookie, form: { business_name: "Polish Co", timezone: "America/Los_Angeles" } });
    const saved = await sql("SELECT timezone, timezone_confirmed FROM users WHERE email = $1", ["zone@example.com"]);
    assert.equal(saved[0].timezone, "America/Los_Angeles");
    const created = await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Roof", item_description: "Work", item_qty: "1", item_price: "100", tax_percent: "8.875" } });
    const id = (created.headers.get("location") || "").match(/\/estimates\/(\d+)/)?.[1];
    assert.ok(id);
    await send("/estimates/" + id + "/send", { method: "POST", cookie, form: {} });
    const est = await sql("SELECT share_token, tax_rate_bps, tax_cents FROM estimates WHERE id = $1", [id]);
    assert.equal(Number(est[0].tax_rate_bps), 8875);
    assert.equal(Number(est[0].tax_cents), 888);
    const approve = await send("/e/" + est[0].share_token + "/approve", { method: "POST", form: { approver_name: "Pat", esign_acknowledged: "1", signature_typed: "Pat" } });
    assert.ok(approve.status === 200 || approve.status === 303);
    const pub = await send("/e/" + est[0].share_token);
    assert.match(pub.text, / PT/);
    assert.doesNotMatch(pub.text, / UTC/);
  });

  it("keeps three decimal tax exact", () => {
    assert.equal(parseTaxPercentToBps("8.875"), 8875);
    assert.equal(formatTaxPercent(8875), "8.875");
    assert.equal(formatTaxPercent(8250), "8.25");
    assert.equal(formatTaxPercent(8000), "8");
    const totals = computeDocumentTotals([{ description: "A", qty_thousandths: 1000, unit_price_cents: 10000 }], 8875);
    assert.equal(totals.tax_cents, 888);
  });

  it("counts free estimates monotonically after deletes", async () => {
    const { cookie } = await signup("quota@example.com");
    const ids = [];
    for (let i = 0; i < 5; i++) {
      const created = await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Job " + i, item_description: "Work", item_qty: "1", item_price: "10" } });
      const id = (created.headers.get("location") || "").match(/\/estimates\/(\d+)/)?.[1];
      ids.push(id);
    }
    await send("/estimates/" + ids[0] + "/delete", { method: "POST", cookie, form: { confirm: "yes" } });
    const sixth = await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Sixth", item_description: "Work", item_qty: "1", item_price: "10" } });
    assert.equal(sixth.status, 402);
  });

  it("adds trades, payment button, QR label, and mobile pill height", async () => {
    const { cookie } = await signup("ux@example.com");
    const setup = await send("/setup?step=1", { cookie });
    for (const trade of ["Roofing", "Auto Detailing", "Junk Removal", "General Contracting"]) assert.match(setup.text, new RegExp(trade));
    const step2 = await send("/setup?step=2", { cookie });
    assert.match(step2.text, /\+ Add another payment method/);
    const step3 = await send("/setup?step=3", { cookie });
    for (const key of ["roofing", "auto_detailing", "junk_removal", "general_contracting"]) assert.ok(TRADE_STARTER_PRESETS[key]);
    assert.match(step3.text, /Roofing/);
    const css = await send("/styles.css");
    assert.match(css.text, /min-height:\s*44px/);
  });

  it("rejects unsafe logos and stores a PNG", async () => {
    const { cookie } = await signup("logo@example.com");
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    const html = Buffer.from("<html><body>nope</body></html>");
    const big = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(500 * 1024)]);
    const spoof = Buffer.from("not-an-image");
    for (const buf of [svg, html, big, spoof]) {
      assert.throws(() => validateLogoBytes(buf), (err) => err.statusCode === 400);
      const res = await send("/settings/logo", { method: "POST", cookie, form: { logo_data: "data:image/png;base64," + buf.toString("base64") } });
      assert.equal(res.status, 400);
    }
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
    const ok = await send("/settings/logo", { method: "POST", cookie, form: { logo_data: "data:image/png;base64," + png.toString("base64") } });
    assert.equal(ok.status, 303);
    const settings = await send("/settings", { cookie });
    assert.match(settings.text, /Remove logo/);
    assert.match(settings.text, /data:image\/png;base64,/);
  });

  it("searches quotes, invoices, and clients", async () => {
    const { cookie } = await signup("search@example.com");
    await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Rivera Search", job_title: "Deck", item_description: "Work", item_qty: "1", item_price: "40" } });
    await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Other Person", job_title: "Fence", item_description: "Work", item_qty: "1", item_price: "40" } });
    const found = await send("/?q=Rivera", { cookie });
    assert.match(found.text, /Rivera Search/);
    assert.doesNotMatch(found.text, /Other Person/);
    const quotes = await send("/estimates?q=Deck", { cookie });
    assert.match(quotes.text, /Rivera Search/);
    const invoices = await send("/?filter=invoices&q=nothing-here", { cookie });
    assert.equal(invoices.status, 200);
    await send("/clients", { method: "POST", cookie, form: { name: "Client Searchable" } });
    const clients = await send("/clients?q=Searchable", { cookie });
    assert.match(clients.text, /Client Searchable/);
  });

  it("creates deposit and remaining balance invoices without exceeding the quote", async () => {
    const { cookie } = await signup("deposit@example.com");
    await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", ["deposit@example.com"]);
    const created = await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Job", item_description: "Work", item_qty: "1", item_price: "100", deposit: "25" } });
    const id = (created.headers.get("location") || "").match(/\/estimates\/(\d+)/)?.[1];
    await send("/estimates/" + id + "/send", { method: "POST", cookie, form: {} });
    const est = await sql("SELECT share_token FROM estimates WHERE id = $1", [id]);
    await send("/e/" + est[0].share_token + "/approve", { method: "POST", form: { approver_name: "Pat", esign_acknowledged: "1", signature_typed: "Pat" } });
    const detail = await send("/estimates/" + id, { cookie });
    assert.match(detail.text, /Create Deposit Invoice/);
    assert.match(detail.text, /Create Full Invoice/);
    const dep = await send("/estimates/" + id + "/convert", { method: "POST", cookie, form: { kind: "deposit" } });
    assert.equal(dep.status, 303);
    const after = await send("/estimates/" + id, { cookie });
    assert.match(after.text, /Create Remaining Balance Invoice/);
    const bal = await send("/estimates/" + id + "/convert", { method: "POST", cookie, form: { kind: "balance" } });
    assert.equal(bal.status, 303);
    const rows = await sql("SELECT invoice_kind, total_cents FROM invoices WHERE estimate_id = $1 ORDER BY id", [id]);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].invoice_kind, "deposit");
    assert.equal(Number(rows[0].total_cents), 2500);
    assert.equal(rows[1].invoice_kind, "balance");
    assert.equal(Number(rows[1].total_cents), 7500);
    const again = await send("/estimates/" + id + "/convert", { method: "POST", cookie, form: { kind: "balance" } });
    assert.notEqual(again.status, 303);
  });

  it("shows copy quote link with text and email actions", async () => {
    const { cookie } = await signup("share@example.com");
    const created = await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", customer_email: "pat@example.com", customer_contact: "5551112222", job_title: "Job", item_description: "Work", item_qty: "1", item_price: "40" } });
    const id = (created.headers.get("location") || "").match(/\/estimates\/(\d+)/)?.[1];
    const detail = await send("/estimates/" + id, { cookie });
    assert.match(detail.text, /Copy Quote Link/);
  });

  it("gives deposit and balance invoices distinct numbers and labels", async () => {
    const { cookie } = await signup("numbers@example.com");
    await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", ["numbers@example.com"]);
    const created = await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Job", item_description: "Work", item_qty: "1", item_price: "100", deposit: "25" } });
    const id = (created.headers.get("location") || "").match(/\/estimates\/(\d+)/)?.[1];
    await send("/estimates/" + id + "/send", { method: "POST", cookie, form: {} });
    const est = await sql("SELECT share_token, doc_number FROM estimates WHERE id = $1", [id]);
    await send("/e/" + est[0].share_token + "/approve", { method: "POST", form: { approver_name: "Pat", esign_acknowledged: "1", signature_typed: "Pat" } });
    const dep = await send("/estimates/" + id + "/convert", { method: "POST", cookie, form: { kind: "deposit" } });
    const bal = await send("/estimates/" + id + "/convert", { method: "POST", cookie, form: { kind: "balance" } });
    const depId = (dep.headers.get("location") || "").match(/\/invoices\/(\d+)/)?.[1];
    const balId = (bal.headers.get("location") || "").match(/\/invoices\/(\d+)/)?.[1];
    const n = String(est[0].doc_number);
    const depPage = await send("/invoices/" + depId, { cookie });
    const balPage = await send("/invoices/" + balId, { cookie });
    assert.match(depPage.text, new RegExp("Invoice #" + n + "-DEP"));
    assert.match(depPage.text, /Deposit/);
    assert.match(balPage.text, new RegExp("Invoice #" + n + "-BAL"));
    assert.match(balPage.text, /Balance/);
    assert.doesNotMatch(depPage.text, new RegExp("Invoice #" + n + "-BAL"));
    const list = await send("/?filter=invoices", { cookie });
    assert.match(list.text, new RegExp(n + "-DEP"));
    assert.match(list.text, new RegExp(n + "-BAL"));
    const searchDep = await send("/?filter=invoices&q=" + n + "-DEP", { cookie });
    assert.match(searchDep.text, new RegExp(n + "-DEP"));
    assert.doesNotMatch(searchDep.text, new RegExp(n + "-BAL"));
    const depToken = (await sql("SELECT share_token FROM invoices WHERE id = $1", [depId]))[0].share_token;
    const pub = await send("/i/" + depToken);
    assert.match(pub.text, new RegExp("Invoice #" + n + "-DEP"));
  });

  it("shows accurate empty-search copy and a clear search link", async () => {
    const { cookie } = await signup("emptysearch@example.com");
    await send("/estimates/save", { method: "POST", cookie, form: { customer_name: "Pat", job_title: "Deck", item_description: "Work", item_qty: "1", item_price: "40" } });
    await send("/clients", { method: "POST", cookie, form: { name: "Pat Client" } });
    const invoices = await send("/?filter=invoices&q=zzznomatch", { cookie });
    assert.match(invoices.text, /No matching invoices found/);
    assert.match(invoices.text, /Clear search/);
    assert.doesNotMatch(invoices.text, /No invoices yet/);
    const quotes = await send("/estimates?q=zzznomatch", { cookie });
    assert.match(quotes.text, /No matching quotes found/);
    assert.match(quotes.text, /Clear search/);
    assert.doesNotMatch(quotes.text, /No quotes yet/);
    const work = await send("/?q=zzznomatch", { cookie });
    assert.match(work.text, /No matching jobs found/);
    assert.match(work.text, /Clear search/);
    const clients = await send("/clients?q=zzznomatch", { cookie });
    assert.match(clients.text, /No matching clients found/);
    assert.match(clients.text, /Clear search/);
    assert.doesNotMatch(clients.text, /Save your repeat clients/);
  });

  it("prices the roofing inspection preset and uses common-jobs copy", async () => {
    assert.equal(TRADE_STARTER_PRESETS.roofing.items[0].description, "Roof Inspection & Estimate Visit");
    assert.equal(TRADE_STARTER_PRESETS.roofing.items[0].price, "95.00");
    const { cookie } = await signup("roofcopy@example.com");
    const step3 = await send("/setup?step=3", { cookie });
    assert.match(step3.text, /Save your common jobs/);
    assert.doesNotMatch(step3.text, /Save 1(?:&ndash;|–|-)3 common jobs/);
    await send("/setup/step/3/preset", { method: "POST", cookie, form: { trade: "roofing" } });
    const saved = await sql("SELECT unit_price_cents FROM saved_items WHERE description = $1", ["Roof Inspection & Estimate Visit"]);
    assert.equal(Number(saved[0].unit_price_cents), 9500);
  });
});
