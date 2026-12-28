import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, test } from "node:test";
import { APP_NAME, CLIENT_IP_HEADER, FREE_ESTIMATE_LIMIT, loginDelayMs } from "../src/lib/config.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { handleRequest } from "../src/lib/handler.js";
import { normalizeClientIp } from "../src/lib/http.js";
import { recordLoginFailure } from "../src/lib/store.js";
import {
  addCalendarDays,
  calendarDateInTimeZone,
  expiryTimeZone,
  validUntilHasPassed,
} from "../src/lib/dates.js";
import { followUpSmsBody, formatValidUntil } from "../src/views/html.js";
import {
  computeDocumentTotals,
  computeLineTotalCents,
  formatCents,
  formatQuantityLabel,
  parseDepositToCents,
  parseMoneyToCents,
  parseQtyToThousandths,
  parseTaxPercentToBps,
} from "../src/lib/money.js";
import { csvCell } from "../src/lib/security.js";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";
process.env.PUBLIC_BASE_URL = "https://kovaquote.test";
process.env.KOVAQUOTE_SHOW_RESET_LINK = "1";

async function withFrozenNow(iso, fn) {
  const RealDate = Date;
  const frozen = new RealDate(iso).getTime();
  class FrozenDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(frozen);
      else super(...args);
    }
    static now() {
      return frozen;
    }
  }
  globalThis.Date = FrozenDate;
  try {
    return await fn();
  } finally {
    globalThis.Date = RealDate;
  }
}

function cookieFrom(res) {
  const raw = res.headers.get("set-cookie") || "";
  const match = raw.match(/kq_session=([^;]*)/);
  return match ? `kq_session=${match[1]}` : "";
}

async function read(res) {
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: () => JSON.parse(text) };
}

describe("Money math, quantity wording, and CSV safety", () => {
  test("parses dollars without floating-point drift", () => {
    assert.equal(parseMoneyToCents("0.10") + parseMoneyToCents("0.20"), 30);
    assert.equal(parseMoneyToCents("$1,234.56"), 123456);
    assert.equal(parseMoneyToCents("19.995"), 2000);
    assert.throws(() => parseMoneyToCents("-5.00"));
    assert.equal(parseDepositToCents(""), null);
    assert.equal(parseDepositToCents("25.00"), 2500);
    assert.throws(() => parseDepositToCents("-1"), /negative/);
  });

  test("computes quantity and tax rounding", () => {
    assert.equal(computeLineTotalCents(1500, 3333), 5000);
    const totals = computeDocumentTotals(
      [
        { description: "A", qty_thousandths: 1500, unit: "hr", unit_price_cents: 3333 },
        { description: "B", qty_thousandths: 1000, unit: "board", unit_price_cents: 10001 },
      ],
      parseTaxPercentToBps("7.25"),
    );
    assert.equal(totals.total_cents, 16089);
    assert.equal(formatCents(totals.total_cents), "$160.89");
    assert.equal(parseQtyToThousandths("2.5"), 2500);
  });

  test("quantity wording uses the line unit and never invents job", () => {
    assert.equal(formatQuantityLabel(1000, "hr"), "1 hr");
    assert.equal(formatQuantityLabel(6000, "board"), "6 board");
    assert.equal(formatQuantityLabel(1000, ""), "1");
    assert.doesNotMatch(formatQuantityLabel(1000, "sq ft"), /job/);
  });

  test("CSV formula injection is neutralized", () => {
    assert.equal(csvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
    assert.equal(csvCell("@SUM(1,2)"), `"'@SUM(1,2)"`);
  });

  test("valid-until dates format cleanly and keep older free text", () => {
    assert.equal(formatValidUntil("2027-01-05"), "Jan 5, 2027");
    assert.equal(formatValidUntil("2026-12-20"), "Dec 20, 2026");
    assert.equal(formatValidUntil("next Friday"), "next Friday");
    assert.equal(formatValidUntil(""), "");
  });

  test("valid-until expires when that day ends in the business time zone", () => {
    const pacific = "America/Los_Angeles";
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T07:59:00.000Z"), pacific), false);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T00:01:00.000Z"), pacific), false);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T08:01:00.000Z"), pacific), true);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T11:59:00.000Z"), pacific), true);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T05:01:00.000Z")), false);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T09:59:00.000Z")), false);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T10:00:00.000Z")), true);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T04:59:00.000Z"), "America/New_York"), false);
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T05:01:00.000Z"), "America/New_York"), true);
    assert.equal(expiryTimeZone({ timezone: "America/New_York", timezone_confirmed: true }), "America/New_York");
    assert.equal(expiryTimeZone({ timezone: "America/New_York", timezone_confirmed: false }), "Pacific/Honolulu");
    assert.equal(validUntilHasPassed("2026-12-23", new Date("2026-12-24T00:01:00.000Z"), "UTC"), true);
    assert.equal(validUntilHasPassed("next Friday", new Date("2026-12-24T12:00:00.000Z"), pacific), false);
    assert.equal(validUntilHasPassed("2026-02-31", new Date("2026-12-24T12:00:00.000Z"), pacific), false);
    assert.equal(formatValidUntil("2026-12-20"), "Dec 20, 2026");
  });

  test("valid-until midnight holds across daylight-saving changes", () => {
    const pacific = "America/Los_Angeles";
    assert.equal(validUntilHasPassed("2026-03-07", new Date("2026-03-08T07:59:00.000Z"), pacific), false);
    assert.equal(validUntilHasPassed("2026-03-07", new Date("2026-03-08T08:00:00.000Z"), pacific), true);
    assert.equal(validUntilHasPassed("2026-03-08", new Date("2026-03-09T06:59:00.000Z"), pacific), false);
    assert.equal(validUntilHasPassed("2026-03-08", new Date("2026-03-09T07:00:00.000Z"), pacific), true);
    assert.equal(validUntilHasPassed("2026-11-01", new Date("2026-11-02T07:59:00.000Z"), pacific), false);
    assert.equal(validUntilHasPassed("2026-11-01", new Date("2026-11-02T08:00:00.000Z"), pacific), true);
    assert.equal(validUntilHasPassed("2026-03-08", new Date("2026-03-09T03:59:00.000Z"), "America/New_York"), false);
    assert.equal(validUntilHasPassed("2026-03-08", new Date("2026-03-09T04:00:00.000Z"), "America/New_York"), true);
  });

  test("follow-up wording stays polite and changes near or past valid until", () => {
    const open = followUpSmsBody({
      customerName: "Elena Alvarez",
      businessName: "Owner A Services",
      shareUrl: "https://kovaquote.test/e/abc",
      validUntil: "2099-01-05",
    });
    assert.match(open, /just checking in/);
    assert.doesNotMatch(open, /win rate|close rate|conversion/i);

    const soon = new Date();
    soon.setDate(soon.getDate() + 1);
    const soonIso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`;
    const near = followUpSmsBody({
      customerName: "Elena Alvarez",
      businessName: "Owner A Services",
      shareUrl: "https://kovaquote.test/e/abc",
      validUntil: soonIso,
    });
    assert.match(near, /valid until/);
    assert.match(near, /reminder/);

    const past = new Date();
    past.setDate(past.getDate() - 2);
    const pastIso = `${past.getFullYear()}-${String(past.getMonth() + 1).padStart(2, "0")}-${String(past.getDate()).padStart(2, "0")}`;
    const expired = followUpSmsBody({
      customerName: "Elena Alvarez",
      businessName: "Owner A Services",
      shareUrl: "https://kovaquote.test/e/abc",
      validUntil: pastIso,
    });
    assert.match(expired, /was valid until/);
    assert.match(expired, /still want to go ahead/);
  });

  test("failed logins slow down outside the test environment", () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      assert.equal(loginDelayMs(1), 0);
      assert.ok(loginDelayMs(2) > 0);
      assert.ok(loginDelayMs(4) > loginDelayMs(2));
      assert.ok(loginDelayMs(5, true) >= 1500);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});

describe("KovaQuote HTTP workflow, roles, and security", () => {
  let server;
  let baseUrl;

  before(async () => {
    server = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
        else headers.set(k, v);
      }
      headers.delete(CLIENT_IP_HEADER);
      headers.delete("x-forwarded-for");
      const ip = normalizeClientIp(req.socket?.remoteAddress);
      if (ip) headers.set(CLIENT_IP_HEADER, ip);
      const request = new Request(`http://127.0.0.1${req.url}`, {
        method: req.method,
        headers,
        body,
        duplex: body ? "half" : undefined,
      });
      const response = await handleRequest(request);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() === "set-cookie") res.appendHeader("Set-Cookie", value);
        else res.setHeader(key, value);
      });
      res.end(Buffer.from(await response.arrayBuffer()));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await closeLocalDb();
  });

  async function req(path, { method = "GET", cookie, json, form, headers = {}, redirect = "manual" } = {}) {
    const init = { method, headers: { ...headers }, redirect };
    if (cookie) init.headers.cookie = cookie;
    if (json !== undefined) {
      init.headers["content-type"] = "application/json";
      init.headers.accept = "application/json";
      init.body = typeof json === "string" ? json : JSON.stringify(json);
    } else if (form) {
      init.headers["content-type"] = "application/x-www-form-urlencoded";
      init.body = new URLSearchParams(form).toString();
    }
    return read(await fetch(baseUrl + path, init));
  }

  async function signupAndLogin(email, business = "Sample Service Co") {
    const signup = await req("/signup", {
      method: "POST",
      form: { email, password: "correct-horse", business_name: business },
    });
    assert.equal(signup.status, 303);
    assert.equal(signup.headers.get("location"), "/setup?step=1");
    const login = await req("/login", {
      method: "POST",
      json: { email, password: "correct-horse" },
    });
    assert.equal(login.status, 200);
    return cookieFrom({ headers: login.headers });
  }

  test("visitor landing, pricing, help, logo, and design drafts", async () => {
    const welcomeRedirect = await req("/welcome");
    assert.equal(welcomeRedirect.status, 301);
    assert.equal(welcomeRedirect.headers.get("location"), "/");

    const landing = await req("/");
    assert.equal(landing.status, 200);
    assert.match(landing.text, /KovaQuote/);
    assert.match(landing.text, /Send a quote in 4&nbsp;minutes\./);
    assert.match(landing.text, /Start a free quote/);
    assert.match(landing.text, /Start free &mdash; no card/);
    assert.doesNotMatch(landing.text, /Book a demo/i);
    assert.match(landing.text, /Free for 5 quotes a month\. No card\./);
    assert.doesNotMatch(landing.text, /\[\[PROOF|Verified figures/);
    assert.match(landing.text, /The essentials/);
    assert.match(landing.text, /rel="canonical" href="https:\/\/kovaquote\.test\/"/);
    assert.match(landing.text, /property="og:url" content="https:\/\/kovaquote\.test\/"/);
    assert.match(landing.text, /\/marketing\.css/);
    assert.match(landing.text, /\/marketing\.js/);
    assert.match(landing.text, /\/fonts\/instrument-serif-400\.woff2/);
    assert.match(landing.text, /\/screens\/estimate\.avif/);
    assert.match(landing.text, /\/screens\/estimate\.webp/);
    assert.match(landing.text, /logo-mark\.svg/);
    assert.doesNotMatch(landing.text, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
    assert.doesNotMatch(landing.text, /kovaquote\.apps\.grok\.bot|completely free/i);
    assert.doesNotMatch(landing.text, /QuotePing|EstimateLark|Your app|Colton|Volos|Provo|Utah/i);

    for (const [assetPath, expectedType] of [
      ["/marketing.css", /text\/css/],
      ["/marketing.js", /javascript/],
      ["/fonts/instrument-serif-400.woff2", /font\/woff2/],
      ["/screens/estimate.avif", /image\/avif/],
      ["/screens/estimate.webp", /image\/webp/],
    ]) {
      const asset = await req(assetPath);
      assert.equal(asset.status, 200, assetPath);
      assert.match(asset.headers.get("content-type") || "", expectedType, assetPath);
    }

    const pricing = await req("/pricing");
    assert.match(pricing.text, /Free/);
    assert.match(pricing.text, /\$19/);
    assert.match(pricing.text, /\$149/);
    assert.match(pricing.text, /does not process customer payments/);
    assert.match(pricing.text, /Checkout is not connected yet/);
    assert.match(pricing.text, /Free for 5 estimates a month\. Unlimited: \$19\/month or \$149\/year\./);
    assert.doesNotMatch(pricing.text, /See Monthly|See Yearly|completely free/i);

    const helpRedirect = await req("/help");
    assert.equal(helpRedirect.status, 301);
    assert.equal(helpRedirect.headers.get("location"), "/how-it-works");

    const hiw = await req("/how-it-works");
    assert.equal(hiw.status, 200);
    assert.match(hiw.text, /does not send texts/);
    assert.match(hiw.text, /\$19\/month/);
    assert.match(hiw.text, /\$149\/year/);
    assert.match(hiw.text, /BreadcrumbList/);
    assert.match(hiw.text, /What KovaQuote does not do/);
    assert.doesNotMatch(hiw.text, /7-day trial/i);

    for (const featPath of [
      "/features",
      "/features/quotes",
      "/features/invoicing",
      "/features/payments",
      "/features/follow-up",
    ]) {
      const fRes = await req(featPath);
      assert.equal(fRes.status, 200, featPath);
      assert.match(fRes.text, /BreadcrumbList/, featPath);
      assert.match(fRes.text, /Start a free quote/, featPath);
    }

    for (const indPath of [
      "/industries",
      "/industries/plumbing",
      "/industries/electrical",
      "/industries/hvac",
      "/industries/landscaping",
      "/industries/cleaning",
      "/industries/roofing",
      "/industries/painting",
      "/industries/pressure-washing",
      "/industries/handyman",
      "/industries/tree-service",
      "/industries/fencing",
      "/industries/concrete",
      "/industries/remodeling",
      "/industries/window-gutter",
      "/industries/junk-removal",
      "/industries/pool-service",
      "/industries/pest-control",
      "/industries/flooring",
    ]) {
      const iRes = await req(indPath);
      assert.equal(iRes.status, 200, indPath);
      assert.match(iRes.text, /BreadcrumbList/, indPath);
      assert.match(iRes.text, /Start a free quote/, indPath);
    }

    const logo = await req("/logo.svg");
    assert.equal(logo.status, 200);
    const favicon = await req("/favicon.svg");
    assert.equal(favicon.status, 200);
    const faviconIco = await req("/favicon.ico");
    assert.equal(faviconIco.status, 200);
    assert.match(faviconIco.headers.get("content-type") || "", /image\/svg\+xml|image\/x-icon/);

    const removedDesigns = await req("/designs");
    assert.equal(removedDesigns.status, 404);

    const demoRedirect = await req("/demo");
    assert.equal(demoRedirect.status, 301);
    assert.equal(demoRedirect.headers.get("location"), "/free-quote-generator");

    const ogImgRes = await req("/og/kovaquote-og.png");
    assert.equal(ogImgRes.status, 200);
    assert.match(ogImgRes.headers.get("content-type") || "", /image\/png/);

    for (const mktPath of [
      "/customers",
      "/customers/plumbing-owner",
      "/customers/exterior-crew",
      "/switch",
      "/compare/jobber",
      "/compare/joist",
      "/about",
      "/quote-templates",
      "/quote-templates/plumbing",
      "/quote-templates/electrical",
      "/quote-templates/hvac",
      "/quote-templates/landscaping",
      "/contact",
      "/security",
      "/status",
      "/legal/terms",
      "/legal/privacy",
      "/legal/dpa",
      "/legal/cookies",
      "/thanks/demo",
      "/thanks/contact",
      "/thanks/signup",
    ]) {
      const r = await req(mktPath);
      assert.equal(r.status, 200, mktPath);
      assert.match(r.text, /og:image/, mktPath);
      assert.doesNotMatch(r.text, /Colton|Volos|coltonj231/i, mktPath);
    }

    const unknownHtml = await req("/definitely-not-a-real-route");
    assert.equal(unknownHtml.status, 404);
    assert.match(unknownHtml.text, /That page is not here/);

    const badDemo = await req("/api/demo-requests", {
      method: "POST",
      json: { name: "Alex", email: "not-an-email" },
    });
    assert.equal(badDemo.status, 400);

    const botDemo = await req("/api/demo-requests", {
      method: "POST",
      form: { name: "Bot", email: "bot@example.com", company_website: "http://spam.test" },
    });
    assert.equal(botDemo.status, 303);
    assert.equal(botDemo.headers.get("location"), "/thanks/demo");

    const goodDemo = await req("/api/demo-requests", {
      method: "POST",
      json: { name: "Jamie", email: "jamie@plumb.test", trade: "Plumbing", crew_size: "2-5", message: "Need fast quotes" },
    });
    assert.equal(goodDemo.status, 201);
    assert.ok(goodDemo.json().id);

    const formDemo = await req("/api/demo-requests", {
      method: "POST",
      form: { name: "Sam", email: "sam@hvac.test", trade: "HVAC", crew_size: "1 (solo)", message: "Walkthrough" },
    });
    assert.equal(formDemo.status, 303);
    assert.equal(formDemo.headers.get("location"), "/thanks/demo");
  });

  test("signup does not reveal an existing email, and password length is capped", async () => {
    const first = await req("/signup", {
      method: "POST",
      form: { email: "same@example.com", password: "correct-horse", business_name: "One" },
    });
    const second = await req("/signup", {
      method: "POST",
      form: { email: "same@example.com", password: "another-password", business_name: "Two" },
    });
    assert.equal(first.status, 303);
    assert.equal(first.headers.get("location"), "/setup?step=1");
    const firstCookie = cookieFrom({ headers: first.headers });
    const firstSetup = await req("/setup?step=1", { cookie: firstCookie });
    assert.match(firstSetup.text, /Save this recovery code/);
    assert.match(firstSetup.text, /recovery-code/);
    assert.equal(second.status, 303);
    assert.equal(second.headers.get("location"), "/login?notice=signup");
    const notice = await req("/login?notice=signup");
    assert.match(notice.text, /If this email can be used/);
    assert.doesNotMatch(notice.text, /already exists/);
    assert.doesNotMatch(second.text, /recovery-code/);

    const tooLong = await req("/signup", {
      method: "POST",
      json: { email: "long@example.com", password: "x".repeat(129), business_name: "Long" },
    });
    assert.equal(tooLong.status, 400);
    assert.match(tooLong.text, /at most 128/);
  });

  test("login lockout, null body, https cookie, and HSTS", async () => {
    await req("/signup", {
      method: "POST",
      form: { email: "lock@example.com", password: "correct-horse", business_name: "Lock Co" },
    });
    let last;
    for (let i = 0; i < 5; i++) {
      last = await req("/login", { method: "POST", json: { email: "lock@example.com", password: "wrong-password" } });
    }
    assert.equal(last.status, 429);
    const spoofed = await req("/login", {
      method: "POST",
      json: { email: "lock@example.com", password: "wrong-password" },
      headers: { "x-forwarded-for": "203.0.113.50" },
    });
    assert.equal(spoofed.status, 429);
    // The locked IP must stay blocked even if it tries the right password
    const lockedSameIp = await req("/login", {
      method: "POST",
      json: { email: "lock@example.com", password: "correct-horse" },
    });
    assert.equal(lockedSameIp.status, 429);

    const nullBody = await req("/login", { method: "POST", json: "null" });
    assert.equal(nullBody.status, 400);
    assert.doesNotMatch(nullBody.text, /Cannot read|undefined|stack/i);

    const okLogin = await req("/login", {
      method: "POST",
      json: { email: "same@example.com", password: "correct-horse" },
      headers: { "x-forwarded-proto": "https" },
    });
    assert.equal(okLogin.status, 200);
    const setCookie = okLogin.headers.get("set-cookie") || "";
    assert.match(setCookie, /Secure/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(okLogin.headers.get("strict-transport-security") || "", /max-age=31536000/);
  });

  test("owner estimate flow, draft privacy, approval, invoice, and paid state", async () => {
    const cookie = await signupAndLogin("owner-a@example.com", "Owner A Services");

    const empty = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: "Pat", items: [] },
    });
    assert.equal(empty.status, 400);

    const zero = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: "Pat", items: [{ description: "Unpriced work", qty: "1", unit: "visit", price: "0" }] },
    });
    assert.equal(zero.status, 201);
    const zeroSend = await req(`/api/estimates/${zero.json().estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    assert.equal(zeroSend.status, 400);
    assert.match(zeroSend.text, /price above \$0/);

    const badText = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: { nope: true }, items: [{ description: "Work", qty: "1", unit: "hr", price: "40" }] },
    });
    assert.equal(badText.status, 400);
    assert.doesNotMatch(badText.text, /\[object Object\]/);

    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        customer_contact: "5551112222",
        job_title: "Service visit",
        items: [
          { description: "On-site work", qty: "6", unit: "item", price: "85.00" },
          { description: "Follow-up time", qty: "2", unit: "hr", price: "75.00" },
        ],
      },
    });
    assert.equal(created.status, 201);
    const estimate = created.json().estimate;
    assert.equal(estimate.status, "draft");
    assert.equal(estimate.items[1].unit, "hr");

    const draftPublic = await req(`/e/${estimate.share_token}`);
    assert.equal(draftPublic.status, 404);
    assert.match(draftPublic.text, /href="\/welcome"/);
    assert.doesNotMatch(draftPublic.text, /href="\/login"/);

    const convertDraft = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(convertDraft.status, 400);

    const sent = await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    assert.equal(sent.status, 200);
    assert.equal(sent.json().estimate.status, "sent");

    const preview = await req(`/estimates/${estimate.id}`, { cookie });
    assert.match(preview.text, /https:\/\/kovaquote\.test\/e\//);
    assert.doesNotMatch(preview.text, /127\.0\.0\.1/);

    const customer = await req(`/e/${estimate.share_token}`);
    assert.equal(customer.status, 200);
    assert.match(customer.text, /6 item/);
    assert.match(customer.text, /2 hr/);
    assert.match(customer.text, /Sent/);
    assert.doesNotMatch(customer.text, /1 job/);
    assert.match(customer.text, /logo-mark\.svg/);
    assert.doesNotMatch(customer.text, /owner-a@example.com/);

    const changes = await req(`/e/${estimate.share_token}/request-changes`, {
      method: "POST",
      form: { note: "Please add the railing." },
    });
    assert.equal(changes.status, 200);
    const approve = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Elena Alvarez" , esign_acknowledged: "1" },
    });
    assert.equal(approve.status, 200);
    const acceptedOwner = await req(`/estimates/${estimate.id}`, { cookie });
    assert.match(acceptedOwner.text, /Turn into invoice/);
    assert.doesNotMatch(acceptedOwner.text, /Mark as sent/);

    const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(converted.status, 201);
    const invoice = converted.json().invoice;
    assert.equal(invoice.status, "unpaid");
    assert.equal(invoice.paid_at, null);
    assert.match(invoice.payment_instructions, /Check, cash, or bank transfer/);

    const viewed = await req(`/invoices/${invoice.id}`, { cookie });
    assert.match(viewed.text, /Unpaid/);
    const publicInv = await req(`/i/${invoice.share_token}`);
    assert.match(publicInv.text, /does not collect a payment|Pay the business directly/);
    const afterView = await req(`/api/invoices/${invoice.id}`, { cookie });
    assert.equal(afterView.json().invoice.status, "unpaid");

    const homeUnpaid = await req("/", { cookie });
    assert.match(homeUnpaid.text, /1 unpaid/);
    assert.match(homeUnpaid.text, /Unpaid/);

    const paid = await req(`/api/invoices/${invoice.id}/mark-paid`, { method: "POST", cookie, json: {} });
    assert.equal(paid.json().invoice.status, "paid");
    const unpaidAgain = await req(`/api/invoices/${invoice.id}/mark-unpaid`, { method: "POST", cookie, json: {} });
    assert.equal(unpaidAgain.json().invoice.status, "unpaid");
  });

  test("free plan stops at 5 estimates and points to paid plans", async () => {
    const cookie = await signupAndLogin("free-limit@example.com", "Limit Co");
    for (let i = 0; i < FREE_ESTIMATE_LIMIT; i++) {
      const created = await req("/api/estimates", {
        method: "POST",
        cookie,
        json: {
          customer_name: `Customer ${i}`,
          items: [{ description: "Service call", qty: "1", unit: "hr", price: "90" }],
        },
      });
      assert.equal(created.status, 201);
    }
    const blocked = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Customer 6",
        items: [{ description: "Service call", qty: "1", unit: "hr", price: "90" }],
      },
    });
    assert.equal(blocked.status, 402);
    assert.match(blocked.text, /Monthly is \$19/);
    assert.match(blocked.text, /Yearly is \$149/);
    const page = await req("/estimates/new", { cookie });
    assert.equal(page.status, 402);
    assert.match(page.text, /Free plan limit reached/);
  });

  test("account isolation, logged-out access, and wrong links", async () => {
    const cookieA = await signupAndLogin("iso-a@example.com", "Iso A");
    const cookieB = await signupAndLogin("iso-b@example.com", "Iso B");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: {
        customer_name: "Private Customer",
        items: [{ description: "Secret work", qty: "1", unit: "hr", price: "10" }],
      },
    });
    const id = created.json().estimate.id;
    const stolen = await req(`/api/estimates/${id}`, { cookie: cookieB });
    assert.equal(stolen.status, 404);
    const stolenPage = await req(`/estimates/${id}`, { cookie: cookieB });
    assert.equal(stolenPage.status, 404);
    const csv = await req("/api/export.csv", { cookie: cookieB });
    assert.doesNotMatch(csv.text, /Private Customer|Secret work/);

    const loggedOut = await req("/api/export.csv");
    assert.equal(loggedOut.status, 401);
    const home = await req("/");
    assert.equal(home.status, 200);
    assert.match(home.text, /Start a free quote/);

    const missing = await req("/e/this-token-is-not-real-aaaa");
    assert.equal(missing.status, 404);
    assert.match(missing.text, /Go home/);
    assert.match(missing.text, /href="\/welcome"/);
  });

  test("three kinds of businesses can run estimate to invoice with their own units", async () => {
    const businesses = [
      {
        email: "cleaner@example.com",
        business: "BrightRoom Cleaning",
        pay: "Venmo or check",
        customer: "Priya Shah",
        service: "Move-out cleaning",
        unit: "room",
        qty: "3",
        price: "70.00",
        saved: "Standard clean",
      },
      {
        email: "tutor@example.com",
        business: "Harbor Tutoring",
        pay: "Bank transfer",
        customer: "Luis Ortega",
        service: "Algebra sessions",
        unit: "hour",
        qty: "2",
        price: "55.00",
        saved: "Hourly tutoring",
      },
      {
        email: "photo@example.com",
        business: "Fieldnote Photography",
        pay: "Cash or bank transfer",
        customer: "Amelia Brooks",
        service: "Family portrait session",
        unit: "visit",
        qty: "1",
        price: "240.00",
        saved: "Portrait visit",
      },
    ];

    for (const biz of businesses) {
      const cookie = await signupAndLogin(biz.email, biz.business);
      const settings = await req("/settings", {
        method: "POST",
        cookie,
        form: { business_name: biz.business, payment_instructions: biz.pay },
      });
      assert.equal(settings.status, 200);
      const saved = await req("/settings/saved-items", {
        method: "POST",
        cookie,
        form: { description: biz.saved, unit: biz.unit, price: biz.price },
      });
      assert.equal(saved.status, 303);

      const created = await req("/api/estimates", {
        method: "POST",
        cookie,
        json: {
          customer_name: biz.customer,
          job_title: biz.service,
          items: [{ description: biz.saved, qty: biz.qty, unit: biz.unit, price: biz.price }],
        },
      });
      assert.equal(created.status, 201);
      const estimate = created.json().estimate;
      assert.equal(estimate.items[0].unit, biz.unit);

      await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
      const customer = await req(`/e/${estimate.share_token}`);
      assert.equal(customer.status, 200);
      assert.match(customer.text, new RegExp(`${biz.qty} ${biz.unit}`));
      assert.doesNotMatch(customer.text, /1 job/);
      assert.match(customer.text, new RegExp(biz.business));

      await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: biz.customer , esign_acknowledged: "1" } });
      const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
      assert.equal(converted.status, 201);
      const invoice = converted.json().invoice;
      assert.equal(invoice.status, "unpaid");
      assert.equal(invoice.payment_instructions, biz.pay);
      const paid = await req(`/api/invoices/${invoice.id}/mark-paid`, { method: "POST", cookie, json: {} });
      assert.equal(paid.json().invoice.status, "paid");
    }
  });

  test("saved prices, settings, password change, csv, and branding", async () => {
    const cookie = await signupAndLogin("settings@example.com", "Settings Co");
    const saved = await req("/settings/saved-items", {
      method: "POST",
      cookie,
      form: { description: "Gutter clearing", unit: "hr", price: "80.00" },
    });
    assert.equal(saved.status, 303);
    const settings = await req("/settings", { cookie });
    assert.match(settings.text, /Gutter clearing/);
    assert.match(settings.text, /80\.00/);

    const changed = await req("/settings/password", {
      method: "POST",
      cookie,
      form: { current_password: "correct-horse", new_password: "new-correct-horse" },
    });
    assert.equal(changed.status, 303);
    const relog = await req("/login", {
      method: "POST",
      json: { email: "settings@example.com", password: "new-correct-horse" },
    });
    assert.equal(relog.status, 200);

    const xss = await req("/api/estimates", {
      method: "POST",
      cookie: cookieFrom({ headers: relog.headers }),
      json: {
        customer_name: "<script>alert(1)</script>",
        items: [{ description: "<img src=x onerror=alert(1)>", qty: "1", unit: "hr", price: "12" }],
      },
    });
    const est = xss.json().estimate;
    await req(`/api/estimates/${est.id}/mark-sent`, {
      method: "POST",
      cookie: cookieFrom({ headers: relog.headers }),
      json: {},
    });
    const page = await req(`/e/${est.share_token}`);
    assert.match(page.text, /&lt;script&gt;/);
    assert.doesNotMatch(page.text, /<script>alert/);

    const welcomeRedirect = await req("/welcome");
    assert.equal(welcomeRedirect.status, 301);
    assert.equal(welcomeRedirect.headers.get("location"), "/");
    const landing = await req("/");
    assert.match(landing.text, new RegExp(APP_NAME));
    assert.doesNotMatch(landing.text, /lifetime|pay-per-use|1,000 paid|testimonial/i);
  });

  test("draft share links cannot be approved or changed, and drafts hide Approve", async () => {
    const cookie = await signupAndLogin("draft-lock@example.com", "Draft Lock Co");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Riley Chen",
        items: [{ description: "Site visit", qty: "1", unit: "visit", price: "80" }],
      },
    });
    const estimate = created.json().estimate;
    const draftPage = await req(`/estimates/${estimate.id}`, { cookie });
    assert.equal(draftPage.status, 200);
    assert.doesNotMatch(draftPage.text, /Approve estimate/);
    assert.doesNotMatch(draftPage.text, /Follow up by text/);

    const pub = await req(`/e/${estimate.share_token}`);
    assert.equal(pub.status, 404);
    const approve = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      json: { approver_name: "Riley Chen" , esign_acknowledged: "1" },
    });
    assert.equal(approve.status, 404);
    const changes = await req(`/e/${estimate.share_token}/request-changes`, {
      method: "POST",
      json: { note: "Please change the date." },
    });
    assert.equal(changes.status, 404);
    const stillDraft = await req(`/api/estimates/${estimate.id}`, { cookie });
    assert.equal(stillDraft.json().estimate.status, "draft");
  });

  test("only an accepted estimate can become an invoice on the server", async () => {
    const cookie = await signupAndLogin("convert-guard@example.com", "Convert Guard Co");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Morgan Lee",
        items: [{ description: "Repair visit", qty: "1", unit: "visit", price: "95" }],
      },
    });
    const estimate = created.json().estimate;
    const draftConvert = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(draftConvert.status, 400);
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const sentConvert = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(sentConvert.status, 400);
    assert.match(sentConvert.text, /approved estimate/);
    const sentPage = await req(`/estimates/${estimate.id}`, { cookie });
    assert.doesNotMatch(sentPage.text, /Turn into invoice/);
    await req(`/e/${estimate.share_token}/request-changes`, {
      method: "POST",
      form: { note: "Please add materials." },
    });
    const changesConvert = await req(`/estimates/${estimate.id}/convert`, { method: "POST", cookie, form: {} });
    assert.equal(changesConvert.status, 400);
    await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Morgan Lee" , esign_acknowledged: "1" } });
    const acceptedConvert = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(acceptedConvert.status, 201);
  });

  test("object field values are rejected and never stored as [object Object]", async () => {
    const cookie = await signupAndLogin("plain-text@example.com", "Plain Text Co");
    const badName = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: { first: "Pat" }, items: [{ description: "Work", qty: "1", unit: "hr", price: "20" }] },
    });
    assert.equal(badName.status, 400);
    assert.doesNotMatch(badName.text, /\[object Object\]/);

    const badDesc = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: "Pat", items: [{ description: { text: "Work" }, qty: "1", unit: "hr", price: "20" }] },
    });
    assert.equal(badDesc.status, 400);
    assert.doesNotMatch(badDesc.text, /\[object Object\]/);

    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: { customer_name: "Pat", items: [{ description: "Work", qty: "1", unit: "hr", price: "20" }] },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const badApprover = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      json: { approver_name: { name: "Pat" , esign_acknowledged: "1" } },
    });
    assert.equal(badApprover.status, 400);
    assert.doesNotMatch(badApprover.text, /\[object Object\]/);
    const stillSent = await req(`/api/estimates/${estimate.id}`, { cookie });
    assert.equal(stillSent.json().estimate.status, "sent");
    assert.doesNotMatch(JSON.stringify(stillSent.json()), /\[object Object\]/);
  });

  test("sent estimates show days ago and a follow-up sms link", async () => {
    const cookie = await signupAndLogin("follow-up@example.com", "Follow Up Co");
    const pastIso = addCalendarDays(calendarDateInTimeZone("UTC"), -3);
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        customer_contact: "5551112222",
        job_title: "Service visit",
        valid_until: pastIso,
        items: [{ description: "On-site work", qty: "2", unit: "hr", price: "50" }],
      },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const preview = await req(`/estimates/${estimate.id}`, { cookie });
    assert.match(preview.text, /Sent today/);
    assert.match(preview.text, /Follow up by text/);
    assert.match(preview.text, /sms:/);
    assert.match(preview.text, /does not send the text/);
    assert.match(preview.text, /was(?:%20| )valid(?:%20| )until/);
    assert.doesNotMatch(preview.text, /win rate|close rate|conversion rate/i);
    assert.match(preview.text, /Valid until: /);
    assert.doesNotMatch(preview.text, new RegExp(`Valid until: ${pastIso}`));
  });

  test("valid until uses a date picker and keeps older free-text values readable", async () => {
    const cookie = await signupAndLogin("dates@example.com", "Dates Co");
    const builder = await req("/estimates/new", { cookie });
    assert.match(builder.text, /id="valid_until"[^>]*type="date"|type="date"[^>]*id="valid_until"/);
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        valid_until: "2027-01-05",
        items: [{ description: "On-site work", qty: "1", unit: "hr", price: "50" }],
      },
    });
    const estimate = created.json().estimate;
    const preview = await req(`/estimates/${estimate.id}`, { cookie });
    assert.match(preview.text, /Valid until: Jan 5, 2027/);
    const edit = await req(`/estimates/${estimate.id}/edit`, { cookie });
    assert.match(edit.text, /type="date"/);
    assert.match(edit.text, /value="2027-01-05"/);

    const legacy = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        valid_until: "next Friday",
        items: [{ description: "On-site work", qty: "1", unit: "hr", price: "50" }],
      },
    });
    const legacyEst = legacy.json().estimate;
    const legacyPreview = await req(`/estimates/${legacyEst.id}`, { cookie });
    assert.match(legacyPreview.text, /Valid until: next Friday/);
    const legacyEdit = await req(`/estimates/${legacyEst.id}/edit`, { cookie });
    assert.match(legacyEdit.text, /Current value: next Friday/);
    assert.match(legacyEdit.text, /data-legacy-valid-until="next Friday"/);
  });

  test("wrong passwords are blocked per network without locking the owner out", async () => {
    await req("/signup", {
      method: "POST",
      form: { email: "owner-lock@example.com", password: "correct-horse", business_name: "Owner Lock Co" },
    });
    for (let i = 0; i < 5; i++) {
      await recordLoginFailure("203.0.113.88|owner-lock@example.com", { lock: true });
    }
    const ownerLogin = await req("/login", {
      method: "POST",
      json: { email: "owner-lock@example.com", password: "correct-horse" },
    });
    assert.equal(ownerLogin.status, 200);

    await req("/signup", {
      method: "POST",
      form: { email: "rotate-lock@example.com", password: "correct-horse", business_name: "Rotate Lock Co" },
    });
    let last;
    for (let i = 0; i < 5; i++) {
      last = await req("/login", {
        method: "POST",
        json: { email: "rotate-lock@example.com", password: "wrong-password" },
        headers: { "x-forwarded-for": `198.51.100.${i + 10}` },
      });
    }
    assert.equal(last.status, 429);
  });

  test("fresh adversarial pass for isolation, tokens, XSS, and CSRF", async () => {
    const cookieA = await signupAndLogin("adv-a@example.com", "Adv A");
    const cookieB = await signupAndLogin("adv-b@example.com", "Adv B");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: {
        customer_name: "<script>alert(1)</script>",
        customer_contact: "5551112222",
        job_title: "<img src=x onerror=alert(1)>",
        valid_until: "2027-01-05",
        items: [{ description: "<svg onload=alert(1)>", qty: "1", unit: "hr", price: "33" }],
      },
    });
    const estimate = created.json().estimate;
    assert.ok(estimate.share_token.length >= 32);

    const stolenPatch = await req(`/api/estimates/${estimate.id}`, {
      method: "PATCH",
      cookie: cookieB,
      json: { customer_name: "Hijack" },
    });
    assert.equal(stolenPatch.status, 404);
    const stolenSend = await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie: cookieB, json: {} });
    assert.equal(stolenSend.status, 404);
    const stolenConvert = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie: cookieB, json: {} });
    assert.equal(stolenConvert.status, 404);

    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie: cookieA, json: {} });
    const publicPage = await req(`/e/${estimate.share_token}`);
    assert.match(publicPage.text, /&lt;script&gt;/);
    assert.match(publicPage.text, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(publicPage.text, /<script>alert/);
    assert.doesNotMatch(publicPage.text, /<svg onload/);

    const xssNote = await req(`/e/${estimate.share_token}/request-changes`, {
      method: "POST",
      form: { note: "<script>alert(2)</script>" },
    });
    assert.equal(xssNote.status, 200);
    assert.match(xssNote.text, /&lt;script&gt;alert\(2\)&lt;\/script&gt;/);
    assert.doesNotMatch(xssNote.text, /<script>alert\(2\)<\/script>/);

    await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Adv Customer" , esign_acknowledged: "1" } });
    const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie: cookieA, json: {} });
    const invoice = converted.json().invoice;
    const stolenInvoice = await req(`/api/invoices/${invoice.id}`, { cookie: cookieB });
    assert.equal(stolenInvoice.status, 404);
    const stolenPaid = await req(`/api/invoices/${invoice.id}/mark-paid`, { method: "POST", cookie: cookieB, json: {} });
    assert.equal(stolenPaid.status, 404);
    const stillUnpaid = await req(`/api/invoices/${invoice.id}`, { cookie: cookieA });
    assert.equal(stillUnpaid.json().invoice.status, "unpaid");

    const guessed = await req("/e/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    assert.equal(guessed.status, 404);
    const shortGuess = await req("/e/abc");
    assert.equal(shortGuess.status, 404);
    const numericGuess = await req("/e/1");
    assert.equal(numericGuess.status, 404);

    const csrfSite = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: { customer_name: "CSRF", items: [{ description: "Nope", qty: "1", unit: "hr", price: "10" }] },
      headers: { "sec-fetch-site": "cross-site" },
    });
    assert.equal(csrfSite.status, 403);
    const csrfOrigin = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: { customer_name: "CSRF", items: [{ description: "Nope", qty: "1", unit: "hr", price: "10" }] },
      headers: { origin: "https://evil.example" },
    });
    assert.equal(csrfOrigin.status, 403);
    const opaqueOrigin = await req("/login", {
      method: "POST",
      json: { email: "adv-a@example.com", password: "correct-horse" },
      headers: { origin: "null", "sec-fetch-site": "same-origin" },
    });
    assert.equal(opaqueOrigin.status, 200);
    const publishedHost = await req("/login", {
      method: "POST",
      json: { email: "adv-a@example.com", password: "correct-horse" },
      headers: {
        origin: "https://kovaquote.example",
        host: "provider.internal",
        "sec-fetch-site": "same-origin",
      },
    });
    assert.equal(publishedHost.status, 200);
  });

  test("unpaid invoices list is oldest first, hides paid, and opens a reminder text", async () => {
    const cookieA = await signupAndLogin("unpaid-a@example.com", "Unpaid A Co");
    const cookieB = await signupAndLogin("unpaid-b@example.com", "Unpaid B Co");

    async function makeInvoice(cookie, customer, price) {
      const created = await req("/api/estimates", {
        method: "POST",
        cookie,
        json: {
          customer_name: customer,
          customer_contact: "5551112222",
          items: [{ description: "Service visit", qty: "1", unit: "visit", price }],
        },
      });
      const estimate = created.json().estimate;
      await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
      await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: customer , esign_acknowledged: "1" } });
      const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
      await req(`/api/invoices/${converted.json().invoice.id}/mark-sent`, { method: "POST", cookie, json: {} });
      return converted.json().invoice;
    }

    const older = await makeInvoice(cookieA, "Older Customer", "40");
    const newer = await makeInvoice(cookieA, "Newer Customer", "80");
    const paid = await makeInvoice(cookieA, "Paid Customer", "20");
    await sql("UPDATE invoices SET sent_at = NOW() - INTERVAL '3 days' WHERE id = $1", [older.id]);
    await req(`/api/invoices/${paid.id}/mark-paid`, { method: "POST", cookie: cookieA, json: {} });

    const loggedOut = await req("/unpaid");
    assert.equal(loggedOut.status, 303);
    const loggedOutApi = await req("/api/unpaid");
    assert.equal(loggedOutApi.status, 401);

    const page = await req("/unpaid", { cookie: cookieA });
    assert.equal(page.status, 200);
    assert.match(page.text, /Older Customer/);
    assert.match(page.text, /Newer Customer/);
    assert.doesNotMatch(page.text, /Paid Customer/);
    assert.match(page.text, /Invoice #/);
    assert.match(page.text, /Sent 3 days ago/);
    assert.doesNotMatch(page.text, /overdue/i);
    assert.doesNotMatch(page.text, /paid faster|get people paid/i);
    const olderAt = page.text.indexOf("Older Customer");
    const newerAt = page.text.indexOf("Newer Customer");
    assert.ok(olderAt >= 0 && newerAt > olderAt);
    assert.match(page.text, /Remind by text/);
    assert.match(page.text, /sms:/);
    assert.match(page.text, /does not send the text/);
    const decoded = decodeURIComponent(page.text);
    assert.match(decoded, /Hi Older Customer, a reminder that invoice #/);
    assert.match(decoded, /is still open:/);
    assert.match(decoded, /Thank you, Unpaid A Co/);

    const reminded = await req(`/invoices/${older.id}/reminded`, { method: "POST", cookie: cookieA, form: {} });
    assert.equal(reminded.status, 303);
    const afterRemind = await req("/unpaid", { cookie: cookieA });
    assert.match(afterRemind.text, /Reminded on /);

    const stolenPage = await req("/unpaid", { cookie: cookieB });
    assert.doesNotMatch(stolenPage.text, /Older Customer|Newer Customer/);
    const stolenApi = await req("/api/unpaid", { cookie: cookieB });
    assert.equal(stolenApi.status, 200);
    assert.equal(stolenApi.json().invoices.length, 0);
    const stolenRemind = await req(`/api/invoices/${older.id}/reminded`, { method: "POST", cookie: cookieB, json: {} });
    assert.equal(stolenRemind.status, 404);
  });

  test("optional deposit stays off by default and cannot exceed the total", async () => {
    const cookie = await signupAndLogin("deposit@example.com", "Deposit Co");
    const builder = await req("/estimates/new", { cookie });
    assert.match(builder.text, /id="deposit"/);
    assert.match(builder.text, /Check your state's rules on deposits/);
    assert.doesNotMatch(builder.text, /value="50"|50%/);

    const blank = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        items: [{ description: "On-site work", qty: "2", unit: "hr", price: "50" }],
      },
    });
    assert.equal(blank.status, 201);
    assert.equal(blank.json().estimate.deposit_cents, null);
    const blankPreview = await req(`/estimates/${blank.json().estimate.id}`, { cookie });
    assert.doesNotMatch(blankPreview.text, /Deposit due on acceptance/);
    assert.doesNotMatch(blankPreview.text, /Balance after deposit/);

    const tooMuch = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        deposit: "150.00",
        items: [{ description: "On-site work", qty: "2", unit: "hr", price: "50" }],
      },
    });
    assert.equal(tooMuch.status, 400);
    assert.match(tooMuch.text, /cannot be more than the total/);

    const equalTotal = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        deposit: "100.00",
        items: [{ description: "On-site work", qty: "2", unit: "hr", price: "50" }],
      },
    });
    assert.equal(equalTotal.status, 201);
    assert.equal(equalTotal.json().estimate.deposit_cents, 10000);

    const negative = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        deposit: "-10",
        items: [{ description: "On-site work", qty: "2", unit: "hr", price: "50" }],
      },
    });
    assert.equal(negative.status, 400);
    assert.match(negative.text, /cannot be negative/);

    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Elena Alvarez",
        deposit: "25.00",
        valid_until: "2027-01-05",
        not_included: "Materials",
        items: [{ description: "On-site work", qty: "2", unit: "hr", price: "50" }],
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json().estimate.deposit_cents, 2500);
    const preview = await req(`/estimates/${created.json().estimate.id}`, { cookie });
    assert.match(preview.text, /Deposit due on acceptance/);
    assert.match(preview.text, /\$25\.00/);
    assert.match(preview.text, /Balance after deposit/);
    assert.match(preview.text, /\$75\.00/);

    await req(`/api/estimates/${created.json().estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const customer = await req(`/e/${created.json().estimate.share_token}`);
    assert.match(customer.text, /Deposit due on acceptance/);
    await req(`/e/${created.json().estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Elena Alvarez" , esign_acknowledged: "1" } });
    const converted = await req(`/api/estimates/${created.json().estimate.id}/convert`, { method: "POST", cookie, json: {} });
    const invoice = converted.json().invoice;
    assert.equal(invoice.deposit_cents, 2500);
    const invoicePage = await req(`/invoices/${invoice.id}`, { cookie });
    assert.match(invoicePage.text, /Deposit/);
    assert.doesNotMatch(invoicePage.text, /Deposit due on acceptance/);
    assert.match(invoicePage.text, /<span>Total<\/span>/);
    assert.match(invoicePage.text, /Amount due<\/span><strong class="num">\$/);
    assert.match(invoicePage.text, /data-print/);
    assert.doesNotMatch(invoicePage.text, /onclick=/);
    const publicInv = await req(`/i/${invoice.share_token}`);
    assert.match(publicInv.text, /Deposit/);
    assert.doesNotMatch(publicInv.text, /Deposit due on acceptance/);
    assert.match(publicInv.text, /does not collect a payment|Pay the business directly/);
  });

  test("approval record freezes the accepted version and survives later edits", async () => {
    const cookieA = await signupAndLogin("approve-a@example.com", "Approve A Co");
    const cookieB = await signupAndLogin("approve-b@example.com", "Approve B Co");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: {
        customer_name: "Elena Alvarez",
        job_title: "Service visit",
        not_included: "Paint",
        valid_until: "2027-01-05",
        tax_percent: "10",
        deposit: "20.00",
        items: [{ description: "On-site work", qty: "2", unit: "hr", price: "50" }],
      },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie: cookieA, json: {} });
    const approved = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Elena Alvarez" , esign_acknowledged: "1" },
    });
    assert.equal(approved.status, 200);
    assert.match(approved.text, /Approved by Elena Alvarez on /);
    assert.match(approved.text, /\b(PT|ET|CT|MT|UTC)\b/);
    assert.match(approved.text, /View accepted version/);
    assert.doesNotMatch(approved.text, /Changed after approval/);
    assert.doesNotMatch(approved.text, /legal proof|legally binding/i);

    const ownerAccepted = await req(`/estimates/${estimate.id}`, { cookie: cookieA });
    assert.match(ownerAccepted.text, /Approved by Elena Alvarez on /);
    assert.match(ownerAccepted.text, /View accepted version/);

    const frozen = await req(`/estimates/${estimate.id}/accepted`, { cookie: cookieA });
    assert.equal(frozen.status, 200);
    assert.match(frozen.text, /Approval record/);
    assert.match(frozen.text, /On-site work/);
    assert.match(frozen.text, /2 hr/);
    assert.match(frozen.text, /\$50\.00/);
    assert.match(frozen.text, /Paint/);
    assert.match(frozen.text, /Jan 5, 2027/);
    assert.match(frozen.text, /Tax \(10%\)/);
    assert.match(frozen.text, /\$10\.00/);
    assert.match(frozen.text, /\$110\.00/);
    assert.match(frozen.text, /Deposit due on acceptance/);
    assert.match(frozen.text, /\$20\.00/);
    assert.doesNotMatch(frozen.text, /legal proof/i);

    const customerFrozen = await req(`/e/${estimate.share_token}/accepted`);
    assert.equal(customerFrozen.status, 200);
    assert.match(customerFrozen.text, /Approval record/);
    assert.match(customerFrozen.text, /Approved by Elena Alvarez on /);

    const stolenOwner = await req(`/estimates/${estimate.id}/accepted`, { cookie: cookieB });
    assert.equal(stolenOwner.status, 404);

    const edited = await req(`/api/estimates/${estimate.id}`, {
      method: "PATCH",
      cookie: cookieA,
      json: {
        customer_name: "Elena Alvarez",
        job_title: "Service visit",
        not_included: "Paint",
        valid_until: "2027-01-05",
        tax_percent: "10",
        deposit: "20.00",
        items: [{ description: "On-site work plus materials", qty: "2", unit: "hr", price: "55" }],
      },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.json().estimate.status, "sent");
    assert.equal(edited.json().estimate.changed_after_approval, true);

    const changedPage = await req(`/estimates/${estimate.id}`, { cookie: cookieA });
    assert.match(changedPage.text, /Changed after approval/);
    assert.match(changedPage.text, /View accepted version/);
    const stillFrozen = await req(`/estimates/${estimate.id}/accepted`, { cookie: cookieA });
    assert.match(stillFrozen.text, /On-site work/);
    assert.doesNotMatch(stillFrozen.text, /On-site work plus materials/);
    const convertTooSoon = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie: cookieA, json: {} });
    assert.equal(convertTooSoon.status, 400);

    const customerChanged = await req(`/e/${estimate.share_token}`);
    assert.match(customerChanged.text, /Changed after approval/);
    assert.match(customerChanged.text, /Sign &amp; approve changes/);
    await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Elena Alvarez" , esign_acknowledged: "1" } });
    const history = await req(`/estimates/${estimate.id}/accepted`, { cookie: cookieA });
    assert.match(history.text, /On-site work plus materials/);
    assert.match(history.text, /Approval record history/);
    const records = await sql(
      "SELECT id FROM estimate_approval_records WHERE estimate_id = $1 ORDER BY id ASC",
      [estimate.id],
    );
    assert.equal(records.length, 2);
    const first = await req(`/e/${estimate.share_token}/accepted/${records[0].id}`);
    assert.match(first.text, /On-site work/);
    assert.doesNotMatch(first.text, /plus materials/);

    const other = await req("/api/estimates", {
      method: "POST",
      cookie: cookieB,
      json: {
        customer_name: "Other Customer",
        items: [{ description: "Other work", qty: "1", unit: "visit", price: "30" }],
      },
    });
    await req(`/api/estimates/${other.json().estimate.id}/mark-sent`, { method: "POST", cookie: cookieB, json: {} });
    await req(`/e/${other.json().estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Other Customer" , esign_acknowledged: "1" } });
    const otherRecords = await sql("SELECT id FROM estimate_approval_records WHERE estimate_id = $1", [
      other.json().estimate.id,
    ]);
    const crossShare = await req(`/e/${estimate.share_token}/accepted/${otherRecords[0].id}`);
    assert.equal(crossShare.status, 404);

    const legacy = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: {
        customer_name: "Legacy Customer",
        items: [{ description: "Legacy work", qty: "1", unit: "visit", price: "45" }],
      },
    });
    const legacyEst = legacy.json().estimate;
    await req(`/api/estimates/${legacyEst.id}/mark-sent`, { method: "POST", cookie: cookieA, json: {} });
    await sql(
      "UPDATE estimates SET status = 'accepted', approved_at = NOW(), approved_by_name = 'Legacy Customer' WHERE id = $1",
      [legacyEst.id],
    );
    const legacyPage = await req(`/estimates/${legacyEst.id}`, { cookie: cookieA });
    assert.match(legacyPage.text, /Approved by Legacy Customer on /);
    assert.doesNotMatch(legacyPage.text, /View accepted version/);
    const legacyFrozen = await req(`/estimates/${legacyEst.id}/accepted`, { cookie: cookieA });
    assert.equal(legacyFrozen.status, 404);

    const xss = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: {
        customer_name: "<script>alert(3)</script>",
        items: [{ description: "<img src=x onerror=alert(1)>", qty: "1", unit: "hr", price: "40" }],
      },
    });
    const xssEst = xss.json().estimate;
    await req(`/api/estimates/${xssEst.id}/mark-sent`, { method: "POST", cookie: cookieA, json: {} });
    await req(`/e/${xssEst.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "<script>alert(4)</script>" , esign_acknowledged: "1" },
    });
    const xssAccepted = await req(`/estimates/${xssEst.id}/accepted`, { cookie: cookieA });
    assert.match(xssAccepted.text, /&lt;script&gt;alert\(4\)&lt;\/script&gt;/);
    assert.match(xssAccepted.text, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(xssAccepted.text, /<script>alert\(4\)<\/script>/);
    assert.doesNotMatch(xssAccepted.text, /<img src=x onerror=alert\(1\)>/);
    const xssConverted = await req(`/api/estimates/${xssEst.id}/convert`, { method: "POST", cookie: cookieA, json: {} });
    assert.equal(xssConverted.status, 201);
    const xssUnpaid = await req("/unpaid", { cookie: cookieA });
    assert.match(xssUnpaid.text, /&lt;script&gt;alert\(3\)&lt;\/script&gt;/);
    assert.doesNotMatch(xssUnpaid.text, /<script>alert\(3\)<\/script>/);

    const draft = await req("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: {
        customer_name: "Draft Customer",
        items: [{ description: "Draft work", qty: "1", unit: "visit", price: "15" }],
      },
    });
    const draftAccepted = await req(`/e/${draft.json().estimate.share_token}/accepted`);
    assert.equal(draftAccepted.status, 404);
  });

  test("concurrent edit and approve cannot invoice an unapproved version", async () => {
    const cookie = await signupAndLogin("race-owner@example.com", "Race Co");
    await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", ["race-owner@example.com"]);
    let bad = 0;
    for (let trial = 0; trial < 12; trial++) {
      const created = await req("/api/estimates", {
        method: "POST",
        cookie,
        json: {
          customer_name: "Race Customer",
          items: [{ description: "Original line", qty: "1", unit: "visit", price: "10.00" }],
        },
      });
      assert.equal(created.status, 201);
      const estimate = created.json().estimate;
      await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
      const customerPage = await req(`/e/${estimate.share_token}`);
      const versionMatch = customerPage.text.match(/name="content_version" value="([^"]+)"/);
      assert.ok(versionMatch);
      await Promise.all([
        req(`/e/${estimate.share_token}/approve`, {
          method: "POST",
          form: { approver_name: "Race Customer", content_version: versionMatch[1] , esign_acknowledged: "1" },
        }),
        req(`/api/estimates/${estimate.id}`, {
          method: "PATCH",
          cookie,
          json: {
            customer_name: "Race Customer",
            items: [{ description: "Edited line", qty: "1", unit: "visit", price: "99.00" }],
          },
        }),
      ]);
      const live = await req(`/api/estimates/${estimate.id}`, { cookie });
      const est = live.json().estimate;
      const edited = est.items?.[0]?.description === "Edited line" || est.total_cents === 9900;
      const records = await sql(
        "SELECT snapshot_json FROM estimate_approval_records WHERE estimate_id = $1 ORDER BY id DESC LIMIT 1",
        [estimate.id],
      );
      const snapshot = records[0] ? JSON.parse(records[0].snapshot_json) : null;
      const snapshotEdited = snapshot?.items?.[0]?.description === "Edited line" || snapshot?.total_cents === 9900;
      if (est.status === "accepted" && edited && !snapshotEdited) bad += 1;
      if (est.status === "accepted" && snapshot && Boolean(edited) !== Boolean(snapshotEdited)) bad += 1;
      if (est.status === "accepted") {
        const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
        if (converted.status === 201) {
          const invoice = converted.json().invoice;
          const invoiceEdited = invoice.items?.[0]?.description === "Edited line" || invoice.total_cents === 9900;
          if (!snapshot || Boolean(invoiceEdited) !== Boolean(snapshotEdited)) bad += 1;
        } else if (snapshot && Boolean(edited) === Boolean(snapshotEdited)) {
          bad += 1;
        }
      } else if (edited) {
        const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
        if (converted.status === 201) bad += 1;
      }
      if (est.status === "accepted" && !edited) {
        const frozen = await req(`/estimates/${estimate.id}/accepted`, { cookie });
        if (frozen.status === 200 && /Edited line/.test(frozen.text)) bad += 1;
      }
    }
    assert.equal(bad, 0);
  });

  test("a stale customer approval is refused after the estimate changes", async () => {
    const cookie = await signupAndLogin("stale-approve@example.com", "Stale Co");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Stale Customer",
        items: [{ description: "Original line", qty: "1", unit: "visit", price: "10.00" }],
      },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const customerPage = await req(`/e/${estimate.share_token}`);
    const versionMatch = customerPage.text.match(/name="content_version" value="([^"]+)"/);
    assert.ok(versionMatch);
    await req(`/api/estimates/${estimate.id}`, {
      method: "PATCH",
      cookie,
      json: {
        customer_name: "Stale Customer",
        items: [{ description: "Edited line", qty: "1", unit: "visit", price: "99.00" }],
      },
    });
    const stale = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Stale Customer", content_version: versionMatch[1] , esign_acknowledged: "1" },
    });
    assert.equal(stale.status, 409);
    assert.match(stale.text, /changed/);
    const live = await req(`/api/estimates/${estimate.id}`, { cookie });
    assert.equal(live.json().estimate.status, "sent");
    const convert = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(convert.status, 400);
  });

  test("unpaid list and reminder use the balance after a deposit", async () => {
    const cookie = await signupAndLogin("unpaid-deposit@example.com", "Deposit Reminder Co");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Balance Customer",
        customer_contact: "5551112222",
        tax_percent: "10",
        deposit: "25.00",
        items: [{ description: "Service visit", qty: "1", unit: "visit", price: "100.00" }],
      },
    });
    const estimate = created.json().estimate;
    assert.equal(estimate.total_cents, 11000);
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Balance Customer" , esign_acknowledged: "1" } });
    const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(converted.status, 201);
    const invoicePage = await req(`/invoices/${converted.json().invoice.id}`, { cookie });
    assert.match(invoicePage.text, /<span>Total<\/span><span class="num">\$110\.00<\/span>/);
    assert.match(invoicePage.text, /Amount due<\/span><strong class="num">\$85\.00<\/strong>/);
    assert.doesNotMatch(invoicePage.text, /Amount due<\/span><strong class="num">\$110\.00<\/strong>/);
    assert.match(invoicePage.text, /Deposit/);
    assert.match(invoicePage.text, /\$25\.00/);
    const customerInvoice = await req(`/i/${converted.json().invoice.share_token}`);
    assert.match(customerInvoice.text, /Amount due \$85\.00/);
    assert.match(customerInvoice.text, /The total is \$110\.00/);
    assert.match(customerInvoice.text, /Amount due<\/span><strong class="num">\$85\.00<\/strong>/);
    assert.doesNotMatch(customerInvoice.text, /Amount due<\/span><strong class="num">\$110\.00<\/strong>/);

    const unpaid = await req("/unpaid", { cookie });
    assert.match(unpaid.text, /\$85\.00/);
    assert.match(unpaid.text, /Amount due \$85\.00/);
    assert.match(unpaid.text, /Total \$110\.00/);
    assert.match(unpaid.text, /Deposit \$25\.00/);
    assert.match(unpaid.text, /Balance after deposit \$85\.00/);
    assert.match(unpaid.text, /Not sent yet/);
    assert.doesNotMatch(unpaid.text, /Sent today/);
    assert.doesNotMatch(unpaid.text, /Remind by text/);
    assert.match(unpaid.text, /Open invoice to send it/);
    const markedSent = await req(`/invoices/${converted.json().invoice.id}/send`, { method: "POST", cookie, form: {} });
    assert.equal(markedSent.status, 303);
    const unpaidAfterSend = await req("/unpaid", { cookie });
    assert.match(unpaidAfterSend.text, /Sent today/);
    assert.doesNotMatch(unpaidAfterSend.text, /Not sent yet/);
    const decoded = decodeURIComponent(unpaidAfterSend.text);
    assert.match(decoded, /invoice #/);
    assert.match(decoded, /still has \$85\.00 due/);
    assert.match(decoded, /\$25\.00 deposit/);
    assert.match(decoded, /The total is \$110\.00/);
    assert.doesNotMatch(decoded, /invoice #\d+ for \$110\.00/);
    const homeWithDeposit = await req("/", { cookie });
    assert.match(homeWithDeposit.text, /Amount due \$85\.00/);
    assert.match(homeWithDeposit.text, /Total \$110\.00/);
    assert.match(homeWithDeposit.text, /Balance after deposit \$85\.00/);
    const home = await req("/", { cookie });
    assert.match(home.text, /1 unpaid · \$85\.00/);
  });

  test("expired estimates refuse approval and change requests until the date is extended", async () => {
    const cookie = await signupAndLogin("expiry@example.com", "Expiry Co");
    await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", ["expiry@example.com"]);
    const freshZone = await sql("SELECT timezone, timezone_confirmed FROM users WHERE email = $1", ["expiry@example.com"]);
    assert.equal(freshZone[0].timezone, "");
    assert.equal(freshZone[0].timezone_confirmed, false);
    const settings = await req("/settings", { cookie });
    assert.match(settings.text, /name="timezone"/);
    assert.match(settings.text, /Not set/);
    assert.match(settings.text, /every US time zone/);
    assert.match(settings.text, /Choose a time zone/);
    const untouched = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Unset Zone Customer",
        valid_until: "2099-01-05",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
      },
    });
    const untouchedEst = untouched.json().estimate;
    await req(`/api/estimates/${untouchedEst.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const untouchedPage = await req(`/e/${untouchedEst.share_token}`);
    assert.match(untouchedPage.text, /Valid until: Jan 5, 2099/);
    assert.match(untouchedPage.text, /every US time zone/);
    assert.match(untouchedPage.text, /Approve estimate/);
    const savedZone = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Expiry Co",
        payment_instructions: "Check, cash, or bank transfer.",
        timezone: "America/Los_Angeles",
      },
    });
    assert.equal(savedZone.status, 200);
    assert.match(savedZone.text, /value="America\/Los_Angeles" selected/);
    assert.match(savedZone.text, /end at midnight in this time zone/);
    const savedEast = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Expiry Co",
        payment_instructions: "Check, cash, or bank transfer.",
        timezone: "America/New_York",
      },
    });
    assert.equal(savedEast.status, 200);
    assert.match(savedEast.text, /value="America\/New_York" selected/);
    assert.match(savedEast.text, /end at midnight in this time zone/);
    assert.doesNotMatch(savedEast.text, /every US time zone/);
    const eastRow = await sql("SELECT timezone, timezone_confirmed FROM users WHERE email = $1", ["expiry@example.com"]);
    assert.equal(eastRow[0].timezone, "America/New_York");
    assert.equal(eastRow[0].timezone_confirmed, true);
    const savedPacificAgain = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Expiry Co",
        payment_instructions: "Check, cash, or bank transfer.",
        timezone: "America/Los_Angeles",
      },
    });
    assert.equal(savedPacificAgain.status, 200);
    const badZone = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Expiry Co",
        payment_instructions: "Check, cash, or bank transfer.",
        timezone: "Not/AZone",
      },
    });
    assert.equal(badZone.status, 400);
    const pacificToday = calendarDateInTimeZone("America/Los_Angeles");
    const easternToday = calendarDateInTimeZone("America/New_York");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Expiry Customer",
        job_title: "Service visit",
        valid_until: "2026-12-20",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
      },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });

    const expiredPage = await req(`/e/${estimate.share_token}`);
    assert.equal(expiredPage.status, 200);
    assert.match(expiredPage.text, /Valid until: Dec 20, 2026/);
    assert.match(expiredPage.text, /Pacific Time/);
    assert.match(expiredPage.text, /expired after Dec 20, 2026/);
    assert.doesNotMatch(expiredPage.text, /Approve estimate/);
    assert.doesNotMatch(expiredPage.text, /Request changes/);

    const ownerPage = await req(`/estimates/${estimate.id}`, { cookie });
    assert.match(ownerPage.text, /expired after Dec 20, 2026/);
    assert.match(ownerPage.text, /Pacific Time/);
    assert.match(ownerPage.text, /Valid until: Dec 20, 2026\. Ends at midnight Pacific Time/);
    assert.match(ownerPage.text, /Extend the valid-until date/);

    const approveExpired = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Expiry Customer" , esign_acknowledged: "1" },
    });
    assert.equal(approveExpired.status, 400);
    assert.match(approveExpired.text, /expired/);
    const changeExpired = await req(`/e/${estimate.share_token}/request-changes`, {
      method: "POST",
      form: { note: "Please add the extra visit." },
    });
    assert.equal(changeExpired.status, 400);
    assert.match(changeExpired.text, /expired/);
    const stillSent = await req(`/api/estimates/${estimate.id}`, { cookie });
    assert.equal(stillSent.json().estimate.status, "sent");

    const extended = await req(`/api/estimates/${estimate.id}`, {
      method: "PATCH",
      cookie,
      json: { valid_until: "2099-01-05" },
    });
    assert.equal(extended.status, 200);
    const reopened = await req(`/e/${estimate.share_token}`);
    assert.match(reopened.text, /Approve estimate/);
    assert.match(reopened.text, /Request changes/);
    assert.doesNotMatch(reopened.text, /expired after/);
    const approved = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Expiry Customer" , esign_acknowledged: "1" },
    });
    assert.equal(approved.status, 200);
    const accepted = await req(`/api/estimates/${estimate.id}`, { cookie });
    assert.equal(accepted.json().estimate.status, "accepted");

    for (const validUntil of [pacificToday, easternToday]) {
      const open = await req("/api/estimates", {
        method: "POST",
        cookie,
        json: {
          customer_name: "Boundary Customer",
          valid_until: validUntil,
          items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
        },
      });
      const openEst = open.json().estimate;
      await req(`/api/estimates/${openEst.id}/mark-sent`, { method: "POST", cookie, json: {} });
      const openPage = await req(`/e/${openEst.share_token}`);
      assert.match(openPage.text, /Approve estimate/);
      assert.doesNotMatch(openPage.text, /expired after/);
      const openApprove = await req(`/e/${openEst.share_token}/approve`, {
        method: "POST",
        form: { approver_name: "Boundary Customer" , esign_acknowledged: "1" },
      });
      assert.equal(openApprove.status, 200);
    }

    const pastUntil = addCalendarDays(pacificToday, -1);
    const past = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Past Customer",
        valid_until: pastUntil,
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
      },
    });
    const pastEst = past.json().estimate;
    await req(`/api/estimates/${pastEst.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const pastPage = await req(`/e/${pastEst.share_token}`);
    assert.match(pastPage.text, /expired after/);
    assert.doesNotMatch(pastPage.text, /Approve estimate/);
    const pastApprove = await req(`/e/${pastEst.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Past Customer" , esign_acknowledged: "1" },
    });
    assert.equal(pastApprove.status, 400);

    const legacy = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Legacy Customer",
        valid_until: "next Friday",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
      },
    });
    const legacyEst = legacy.json().estimate;
    await req(`/api/estimates/${legacyEst.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const legacyPage = await req(`/e/${legacyEst.share_token}`);
    assert.match(legacyPage.text, /Valid until: next Friday/);
    assert.match(legacyPage.text, /Approve estimate/);
    assert.doesNotMatch(legacyPage.text, /expired after/);
  });

  test("chosen Eastern expires at Eastern midnight and an unset zone stays open", async () => {
    const eastCookie = await signupAndLogin("east-boundary@example.com", "East Boundary Co");
    await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", ["east-boundary@example.com"]);
    const savedEast = await req("/settings", {
      method: "POST",
      cookie: eastCookie,
      form: {
        business_name: "East Boundary Co",
        payment_instructions: "Check, cash, or bank transfer.",
        timezone: "America/New_York",
      },
    });
    assert.equal(savedEast.status, 200);
    assert.match(savedEast.text, /value="America\/New_York" selected/);
    assert.match(savedEast.text, /end at midnight in this time zone/);
    const eastRow = await sql("SELECT timezone, timezone_confirmed FROM users WHERE email = $1", ["east-boundary@example.com"]);
    assert.equal(eastRow[0].timezone, "America/New_York");
    assert.equal(eastRow[0].timezone_confirmed, true);

    const unsetCookie = await signupAndLogin("unset-boundary@example.com", "Unset Boundary Co");
    await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", ["unset-boundary@example.com"]);
    const unsetRow = await sql("SELECT timezone, timezone_confirmed FROM users WHERE email = $1", ["unset-boundary@example.com"]);
    assert.equal(unsetRow[0].timezone_confirmed, false);

    async function sentEstimate(cookie, customer, validUntil) {
      const created = await req("/api/estimates", {
        method: "POST",
        cookie,
        json: {
          customer_name: customer,
          valid_until: validUntil,
          items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
        },
      });
      const estimate = created.json().estimate;
      await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
      return estimate;
    }

    const eastOpen = await sentEstimate(eastCookie, "East Customer", "2026-12-23");
    const eastLate = await sentEstimate(eastCookie, "East Late Customer", "2026-12-23");
    const eastText = await sentEstimate(eastCookie, "East Text Customer", "next Friday");
    const unsetOpen = await sentEstimate(unsetCookie, "Unset Customer", "2026-12-23");
    const unsetLate = await sentEstimate(unsetCookie, "Unset Late Customer", "2026-12-23");

    await withFrozenNow("2026-12-24T04:59:00.000Z", async () => {
      const page = await req(`/e/${eastOpen.share_token}`);
      assert.match(page.text, /Ends at midnight Eastern Time/);
      assert.match(page.text, /Approve estimate/);
      assert.doesNotMatch(page.text, /expired after/);
      assert.doesNotMatch(page.text, /No time zone is set/);
    });

    await withFrozenNow("2026-12-24T05:01:00.000Z", async () => {
      const eastPage = await req(`/e/${eastLate.share_token}`);
      assert.match(eastPage.text, /expired after Dec 23, 2026/);
      assert.match(eastPage.text, /Eastern Time/);
      assert.doesNotMatch(eastPage.text, /Approve estimate/);
      assert.doesNotMatch(eastPage.text, /No time zone is set/);
      const eastApprove = await req(`/e/${eastLate.share_token}/approve`, {
        method: "POST",
        form: { approver_name: "East Late Customer" , esign_acknowledged: "1" },
      });
      assert.equal(eastApprove.status, 400);
      const eastChange = await req(`/e/${eastLate.share_token}/request-changes`, {
        method: "POST",
        form: { note: "Please add a visit." },
      });
      assert.equal(eastChange.status, 400);

      const textPage = await req(`/e/${eastText.share_token}`);
      assert.match(textPage.text, /Valid until: next Friday/);
      assert.match(textPage.text, /Approve estimate/);
      assert.doesNotMatch(textPage.text, /expired after/);

      const unsetPage = await req(`/e/${unsetOpen.share_token}`);
      assert.match(unsetPage.text, /No time zone is set/);
      assert.match(unsetPage.text, /every US time zone/);
      assert.match(unsetPage.text, /Approve estimate/);
      assert.doesNotMatch(unsetPage.text, /expired after/);
      const unsetApprove = await req(`/e/${unsetOpen.share_token}/approve`, {
        method: "POST",
        form: { approver_name: "Unset Customer" , esign_acknowledged: "1" },
      });
      assert.equal(unsetApprove.status, 200);
    });

    await withFrozenNow("2026-12-24T09:59:00.000Z", async () => {
      const unsetPage = await req(`/e/${unsetLate.share_token}`);
      assert.match(unsetPage.text, /Approve estimate/);
      assert.doesNotMatch(unsetPage.text, /expired after/);
    });

    await withFrozenNow("2026-12-24T10:00:00.000Z", async () => {
      const unsetPage = await req(`/e/${unsetLate.share_token}`);
      assert.match(unsetPage.text, /expired after Dec 23, 2026/);
      assert.match(unsetPage.text, /No time zone is set/);
      assert.match(unsetPage.text, /ended after that day finished in every US time zone/);
      assert.doesNotMatch(unsetPage.text, /stays open/);
      assert.doesNotMatch(unsetPage.text, /Approve estimate/);
      const unsetOwner = await req(`/estimates/${unsetLate.id}`, { cookie: unsetCookie });
      assert.match(unsetOwner.text, /expired after Dec 23, 2026/);
      assert.match(unsetOwner.text, /ended after that day finished in every US time zone/);
      assert.doesNotMatch(unsetOwner.text, /stays open/);
      assert.match(unsetOwner.text, /href="\/settings">Choose a time zone in Settings/);
      const unsetApprove = await req(`/e/${unsetLate.share_token}/approve`, {
        method: "POST",
        form: { approver_name: "Unset Late Customer" , esign_acknowledged: "1" },
      });
      assert.equal(unsetApprove.status, 400);
      const unsetChange = await req(`/e/${unsetLate.share_token}/request-changes`, {
        method: "POST",
        form: { note: "Please add a visit." },
      });
      assert.equal(unsetChange.status, 400);
    });

    const cleared = await req("/settings", {
      method: "POST",
      cookie: eastCookie,
      form: {
        business_name: "East Boundary Co",
        payment_instructions: "Check, cash, or bank transfer.",
        timezone: "",
      },
    });
    assert.equal(cleared.status, 200);
    assert.match(cleared.text, /Not set/);
    const clearedRow = await sql("SELECT timezone, timezone_confirmed FROM users WHERE email = $1", ["east-boundary@example.com"]);
    assert.equal(clearedRow[0].timezone, "");
    assert.equal(clearedRow[0].timezone_confirmed, false);
  });

  test("an unconfirmed Eastern row is asked to choose a zone and other settings do not change expiry", async () => {
    const cookie = await signupAndLogin("legacy-east@example.com", "Legacy East Co");
    await sql("UPDATE users SET plan = 'monthly', timezone = 'America/New_York', timezone_confirmed = FALSE WHERE email = $1", [
      "legacy-east@example.com",
    ]);
    const settings = await req("/settings", { cookie });
    assert.match(settings.text, /Choose a time zone/);
    assert.match(settings.text, /does not have a confirmed time zone/);
    assert.match(settings.text, /Saving other settings leaves the time zone unset/);
    assert.match(settings.text, /Not set/);
    assert.doesNotMatch(settings.text, /value="America\/New_York" selected/);

    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Legacy Customer",
        valid_until: "2026-12-23",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
      },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });

    const saved = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Legacy East Updated",
        payment_instructions: "Check or cash.",
        timezone: "",
      },
    });
    assert.equal(saved.status, 200);
    assert.match(saved.text, /Legacy East Updated/);
    assert.match(saved.text, /Choose a time zone/);
    const row = await sql("SELECT business_name, timezone, timezone_confirmed FROM users WHERE email = $1", [
      "legacy-east@example.com",
    ]);
    assert.equal(row[0].business_name, "Legacy East Updated");
    assert.equal(row[0].timezone, "America/New_York");
    assert.equal(row[0].timezone_confirmed, false);

    await withFrozenNow("2026-12-24T05:01:00.000Z", async () => {
      const page = await req(`/e/${estimate.share_token}`);
      assert.match(page.text, /No time zone is set/);
      assert.match(page.text, /stays open through the end of that day in every US time zone/);
      assert.match(page.text, /Approve estimate/);
      assert.doesNotMatch(page.text, /expired after/);
      const owner = await req(`/estimates/${estimate.id}`, { cookie });
      assert.match(owner.text, /href="\/settings">Choose a time zone in Settings/);
      assert.match(owner.text, /stays open through the end of that day in every US time zone/);
      const approve = await req(`/e/${estimate.share_token}/approve`, {
        method: "POST",
        form: { approver_name: "Legacy Customer" , esign_acknowledged: "1" },
      });
      assert.equal(approve.status, 200);
    });
  });

  test("optional payment methods stay safe, snapshot onto invoices, and stay hidden when unused", async () => {
    const cookie = await signupAndLogin("pay-methods@example.com", "Pay Methods Co");
    const settingsPage = await req("/settings", { cookie });
    assert.match(settingsPage.text, /How customers can pay you/);
    assert.match(settingsPage.text, /does not collect cards or bank details/);

    const unusedInvoiceSetup = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "No Methods Customer",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "40.00" }],
      },
    });
    const unusedEst = unusedInvoiceSetup.json().estimate;
    await req(`/api/estimates/${unusedEst.id}/mark-sent`, { method: "POST", cookie, json: {} });
    await req(`/e/${unusedEst.share_token}/approve`, { method: "POST", form: { approver_name: "No Methods Customer" , esign_acknowledged: "1" } });
    const unusedConverted = await req(`/api/estimates/${unusedEst.id}/convert`, { method: "POST", cookie, json: {} });
    const unusedInvoice = unusedConverted.json().invoice;
    const unusedPublic = await req(`/i/${unusedInvoice.share_token}`);
    assert.match(unusedPublic.text, /How to pay/);
    assert.doesNotMatch(unusedPublic.text, /Ways to pay|Venmo|Cash App|PayPal|Zelle/);

    const badVenmo = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Pay Methods Co",
        payment_instructions: "Check or cash.",
        pay_venmo: "javascript:alert(1)",
        pay_cashapp: "",
        pay_paypal: "",
        pay_zelle: "",
        pay_links: "",
      },
    });
    assert.equal(badVenmo.status, 400);

    const badLink = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Pay Methods Co",
        payment_instructions: "Check or cash.",
        pay_venmo: "",
        pay_cashapp: "",
        pay_paypal: "javascript:alert(1)",
        pay_zelle: "",
        pay_links: "javascript:alert(1)",
      },
    });
    assert.equal(badLink.status, 400);

    const saved = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Pay Methods Co",
        payment_instructions: "Pay the shop directly.",
        pay_venmo: "@payshop",
        pay_cashapp: "$payshop",
        pay_paypal: "payshop",
        pay_zelle: "pay@example.com",
        pay_links: "https://pay.example.com/invoice",
      },
    });
    assert.equal(saved.status, 200);
    assert.match(saved.text, /value="payshop"/);
    assert.match(saved.text, /\$payshop/);

    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Pay Customer",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "80.00" }],
      },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Pay Customer" , esign_acknowledged: "1" } });
    const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(converted.status, 201);
    const invoice = converted.json().invoice;
    assert.equal(invoice.payment_methods.venmo, "payshop");
    assert.equal(invoice.payment_methods.cashapp, "payshop");
    assert.match(invoice.payment_methods.paypal, /^https:\/\/www\.paypal\.com\/paypalme\/payshop/);

    const ownerInvoice = await req(`/invoices/${invoice.id}`, { cookie });
    assert.match(ownerInvoice.text, /Ways to pay/);
    assert.match(ownerInvoice.text, /https:\/\/venmo.com\/u\/payshop/);
    assert.match(ownerInvoice.text, /https:\/\/cash.app\/\$payshop/);
    assert.match(ownerInvoice.text, /pay@example.com/);
    assert.match(ownerInvoice.text, /https:\/\/pay.example.com\/invoice/);
    assert.doesNotMatch(ownerInvoice.text, /javascript:/i);

    const publicInvoice = await req(`/i/${invoice.share_token}`);
    assert.match(publicInvoice.text, /Ways to pay/);
    assert.match(publicInvoice.text, /@payshop/);
    assert.doesNotMatch(publicInvoice.text, /javascript:/i);

    const changed = await req("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Pay Methods Co",
        payment_instructions: "New instructions.",
        pay_venmo: "othershop",
        pay_cashapp: "",
        pay_paypal: "",
        pay_zelle: "",
        pay_links: "",
      },
    });
    assert.equal(changed.status, 200);
    const frozen = await req(`/i/${invoice.share_token}`);
    assert.match(frozen.text, /@payshop/);
    assert.doesNotMatch(frozen.text, /@othershop/);
    assert.match(frozen.text, /Pay the shop directly/);
  });

  test("customer can decline, owner sees it, and editing reopens a draft", async () => {
    const cookie = await signupAndLogin("decline@example.com", "Decline Co");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Decline Customer",
        job_title: "Service visit",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "60.00" }],
      },
    });
    const estimate = created.json().estimate;
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const openPage = await req(`/e/${estimate.share_token}`);
    assert.match(openPage.text, /Decline estimate/);

    const declined = await req(`/e/${estimate.share_token}/decline`, {
      method: "POST",
      form: { note: "Too expensive this month." },
    });
    assert.equal(declined.status, 200);
    assert.match(declined.text, /You declined this estimate/);
    assert.match(declined.text, /Too expensive this month/);
    assert.doesNotMatch(declined.text, /Approve estimate/);

    const approve = await req(`/e/${estimate.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Decline Customer" , esign_acknowledged: "1" },
    });
    assert.equal(approve.status, 400);

    const owner = await req(`/estimates/${estimate.id}`, { cookie });
    assert.match(owner.text, /Declined/);
    assert.match(owner.text, /Too expensive this month/);
    assert.match(owner.text, /Edit estimate/);
    assert.doesNotMatch(owner.text, /Turn into invoice/);

    const edited = await req(`/api/estimates/${estimate.id}`, {
      method: "PATCH",
      cookie,
      json: {
        customer_name: "Decline Customer",
        job_title: "Updated visit",
        items: [{ description: "Visit", qty: "1", unit: "visit", price: "50.00" }],
      },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.json().estimate.status, "draft");
    const closed = await req(`/e/${estimate.share_token}`);
    assert.equal(closed.status, 404);

    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const reopened = await req(`/e/${estimate.share_token}`);
    assert.match(reopened.text, /Approve estimate/);
    assert.match(reopened.text, /Decline estimate/);
    assert.doesNotMatch(reopened.text, /You declined this estimate/);
  });

  test("unknown logged-out pages return 404, customer pages are noindex, and public files exist", async () => {
    const missing = await req("/this-page-does-not-exist");
    assert.equal(missing.status, 404);
    assert.match(missing.text, /Not found/);
    assert.doesNotMatch(missing.headers.get("location") || "", /login/);

    const ownerPath = await req("/settings");
    assert.equal(ownerPath.status, 303);
    assert.equal(ownerPath.headers.get("location"), "/login");

    const robots = await req("/robots.txt");
    assert.equal(robots.status, 200);
    assert.match(robots.text, /Disallow: \/e\//);
    assert.match(robots.text, /Disallow: \/i\//);
    assert.match(robots.text, /Allow: \/pricing/);
    assert.match(robots.text, /Sitemap: https:\/\/kovaquote\.test\/sitemap\.xml/);

    const sitemap = await req("/sitemap.xml");
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.text, /\/pricing/);
    assert.match(sitemap.text, /https:\/\/kovaquote\.test/);

    const termsRedirect = await req("/terms");
    assert.equal(termsRedirect.status, 301);
    assert.equal(termsRedirect.headers.get("location"), "/legal/terms");
    const terms = await req("/legal/terms");
    assert.equal(terms.status, 200);
    assert.match(terms.text, /does not process customer invoice payments/);
    assert.doesNotMatch(terms.text, /Colton|Volos|coltonj231|Facebook/i);

    const privacyRedirect = await req("/privacy");
    assert.equal(privacyRedirect.status, 301);
    assert.equal(privacyRedirect.headers.get("location"), "/legal/privacy");
    const privacy = await req("/legal/privacy");
    assert.equal(privacy.status, 200);
    assert.match(privacy.text, /does not send texts or emails/);

    const manifest = await req("/manifest.webmanifest");
    assert.equal(manifest.status, 200);
    assert.match(manifest.text, /KovaQuote/);
    const icon = await req("/icon-192.png");
    assert.equal(icon.status, 200);

    const cookie = await signupAndLogin("noindex@example.com", "Noindex Co");
    const created = await req("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Index Customer",
        tax_percent: "8.25",
        items: [{ description: "Work", qty: "1", unit: "visit", price: "145.00" }],
      },
    });
    const estimate = created.json().estimate;
    assert.equal(estimate.total_cents, 15696);
    await req(`/api/estimates/${estimate.id}/mark-sent`, { method: "POST", cookie, json: {} });
    const customer = await req(`/e/${estimate.share_token}`);
    assert.match(customer.text, /noindex/);
    assert.match(customer.headers.get("x-robots-tag") || "", /noindex/);
    await req(`/e/${estimate.share_token}/approve`, { method: "POST", form: { approver_name: "Index Customer" , esign_acknowledged: "1" } });
    const converted = await req(`/api/estimates/${estimate.id}/convert`, { method: "POST", cookie, json: {} });
    const invoice = converted.json().invoice;
    const publicInv = await req(`/i/${invoice.share_token}`);
    assert.match(publicInv.text, /noindex/);
    assert.match(publicInv.text, /\$156\.96/);

    const home = await req("/", { cookie });
    assert.doesNotMatch(home.text, /Design drafts/);
    const designs = await req("/designs");
    assert.equal(designs.status, 404);
  });

  test("recovery codes reset a password without email and stay generic on failure", async () => {
    const signup = await req("/signup", {
      method: "POST",
      form: { email: "recover@example.com", password: "correct-horse", business_name: "Recover Co" },
    });
    const setup = await req("/setup?step=1", { cookie: cookieFrom({ headers: signup.headers }) });
    const code = (setup.text.match(/class="recovery-code num">([^<]+)</) || [])[1];
    assert.ok(code);

    const forgot = await req("/forgot");
    assert.match(forgot.text, /does not send email/);
    assert.match(forgot.text, /Recovery code/);
    assert.doesNotMatch(forgot.text, /Password reset by email is not available/);

    const bad = await req("/forgot", {
      method: "POST",
      form: { email: "recover@example.com", recovery_code: "AAAAA-BBBBB-CCCCC-DDDDD", password: "new-correct-horse" },
    });
    assert.equal(bad.status, 400);
    assert.match(bad.text, /Email or recovery code did not match/);

    const missing = await req("/forgot", {
      method: "POST",
      form: { email: "nobody-recover@example.com", recovery_code: code, password: "new-correct-horse" },
    });
    assert.equal(missing.status, 400);
    assert.match(missing.text, /Email or recovery code did not match/);

    const ok = await req("/forgot", {
      method: "POST",
      form: { email: "recover@example.com", recovery_code: code, password: "new-correct-horse" },
    });
    assert.equal(ok.status, 200);
    assert.match(ok.text, /Save this recovery code|new recovery code/i);

    const oldLogin = await req("/login", {
      method: "POST",
      json: { email: "recover@example.com", password: "correct-horse" },
    });
    assert.equal(oldLogin.status, 401);
    const newLogin = await req("/login", {
      method: "POST",
      json: { email: "recover@example.com", password: "new-correct-horse" },
    });
    assert.equal(newLogin.status, 200);
  });

  test("signup stores campaign source and admin export stays closed without a token", async () => {
    const signup = await req("/signup?utm_source=newsletter&utm_medium=email&utm_campaign=spring", {
      method: "POST",
      form: {
        email: "source@example.com",
        password: "correct-horse",
        business_name: "Source Co",
        utm_source: "newsletter",
        utm_medium: "email",
        utm_campaign: "spring",
        referrer_host: "news.example",
      },
    });
    assert.equal(signup.status, 303);
    assert.equal(signup.headers.get("location"), "/setup?step=1");
    const rows = await sql(
      "SELECT utm_source, utm_medium, utm_campaign, referrer_host, created_at FROM users WHERE email = $1",
      ["source@example.com"],
    );
    assert.equal(rows[0].utm_source, "newsletter");
    assert.equal(rows[0].utm_medium, "email");
    assert.equal(rows[0].utm_campaign, "spring");
    assert.equal(rows[0].referrer_host, "news.example");
    assert.ok(rows[0].created_at);

    const closed = await req("/api/admin/signup-sources.csv");
    assert.equal(closed.status, 404);
  });

  test("checkout stays honest when Stripe keys are missing", async () => {
    const cookie = await signupAndLogin("billing-off@example.com", "Billing Off Co");
    const pricing = await req("/pricing", { cookie });
    assert.match(pricing.text, /Checkout is not connected yet/);
    assert.match(pricing.text, /\$19/);
    assert.match(pricing.text, /\$149/);
    assert.doesNotMatch(pricing.text, /completely free/i);
    const checkout = await req("/billing/checkout", { method: "POST", cookie, form: { plan: "monthly" } });
    assert.equal(checkout.status, 200);
    assert.match(checkout.text, /Checkout is not connected yet/);
    assert.match(checkout.text, /Two plans\. Zero payment cut\./);
  });

  test("CSP form-action allows Stripe Checkout and Billing Portal redirects", async () => {
    const cookie = await signupAndLogin("csp-billing@example.com", "CSP Billing Co");
    for (const pathname of ["/", "/pricing", "/settings", "/health"]) {
      const res = await req(pathname, { cookie });
      const csp = res.headers.get("content-security-policy") || "";
      assert.match(
        csp,
        /form-action 'self' https:\/\/checkout\.stripe\.com https:\/\/billing\.stripe\.com/,
        `Expected Stripe form-action CSP on ${pathname}`,
      );
    }
  });

  test("login next parameter redirects safely to /pricing and rejects external URLs", async () => {
    const email = "login-next@example.com";
    const password = "password123";
    await req("/signup", { method: "POST", form: { email, password, business_name: "Login Next Co" } });

    const loginPage = await req("/login?next=/pricing");
    assert.equal(loginPage.status, 200);
    assert.match(loginPage.text, /name="next" value="\/pricing"/);

    const loginOk = await req("/login", { method: "POST", form: { email, password, next: "/pricing" } });
    assert.equal(loginOk.status, 303);
    assert.equal(loginOk.headers.get("location"), "/pricing");

    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com"]) {
      const badRes = await req("/login", { method: "POST", form: { email, password, next: bad } });
      assert.equal(badRes.status, 303);
      assert.equal(badRes.headers.get("location"), "/");
    }
  });

  test("canonical public base URL defaults to kovaquote.com and ignores Host", async () => {
    const { canonicalBaseUrl, CANONICAL_BASE_URL } = await import("../src/lib/config.js");
    const previous = process.env.PUBLIC_BASE_URL;
    delete process.env.PUBLIC_BASE_URL;
    try {
      assert.equal(CANONICAL_BASE_URL, "https://kovaquote.com");
      assert.equal(canonicalBaseUrl(), "https://kovaquote.com");
    } finally {
      process.env.PUBLIC_BASE_URL = previous;
    }
  });

  test("published share links are not kovaquote.com while PUBLIC_BASE_URL is unset", async () => {
    const { shareBaseUrl, shareUrl, canonicalBaseUrl } = await import("../src/lib/config.js");
    const previousBase = process.env.PUBLIC_BASE_URL;
    const previousApp = process.env.CURSOR_APP_ID;
    delete process.env.PUBLIC_BASE_URL;
    process.env.CURSOR_APP_ID = "app_test_unpublished_domain";
    try {
      assert.equal(canonicalBaseUrl(), "https://kovaquote.com");
      assert.equal(shareBaseUrl(), "");
      const link = shareUrl(shareBaseUrl(), "/e/abc123tokenvalue");
      assert.equal(link, "/e/abc123tokenvalue");
      assert.doesNotMatch(link, /kovaquote\.com/);
    } finally {
      process.env.PUBLIC_BASE_URL = previousBase;
      if (previousApp === undefined) delete process.env.CURSOR_APP_ID;
      else process.env.CURSOR_APP_ID = previousApp;
    }
  });

  test("security hardening: headers, atomic free-plan quota, rate limiter, and route IP sanitization", async () => {
    const res = await req("/health");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.match(res.headers.get("permissions-policy") || "", /camera=\(\)/);
    assert.equal(res.headers.get("cross-origin-opener-policy"), "same-origin");
    assert.equal(res.headers.get("x-dns-prefetch-control"), "off");

    // Concurrent estimate creation cannot exceed FREE_ESTIMATE_LIMIT (5)
    const cookie = await signupAndLogin("race-limit@example.com", "Race Limit Co");
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        req("/api/estimates", {
          method: "POST",
          cookie,
          json: {
            customer_name: `Customer ${idx}`,
            items: [{ description: "Service", qty: "1", unit: "job", price: "100" }],
          },
        }),
      ),
    );
    const createdCount = results.filter((r) => r.status === 201).length;
    const blockedCount = results.filter((r) => r.status === 402).length;
    assert.equal(createdCount, FREE_ESTIMATE_LIMIT);
    assert.equal(blockedCount, 3);

    // Rate limiter triggers 429 with Retry-After when enabled
    const { checkRateLimit, clearRateLimits } = await import("../src/lib/ratelimit.js");
    clearRateLimits();
    process.env.KOVAQUOTE_TEST_RATELIMIT = "1";
    try {
      assert.equal(checkRateLimit("test-bucket", { max: 2, windowMs: 60_000 }).allowed, true);
      assert.equal(checkRateLimit("test-bucket", { max: 2, windowMs: 60_000 }).allowed, true);
      const third = checkRateLimit("test-bucket", { max: 2, windowMs: 60_000 });
      assert.equal(third.allowed, false);
      assert.ok(third.retryAfterSeconds >= 1);
    } finally {
      delete process.env.KOVAQUOTE_TEST_RATELIMIT;
      clearRateLimits();
    }

    // Next.js route handler strips attacker-supplied CLIENT_IP_HEADER
    const { GET: nextRouteGet } = await import("../app/[[...path]]/route.js");
    const forgedReq = new Request("http://127.0.0.1:3000/health", {
      headers: { [CLIENT_IP_HEADER]: "198.51.100.99" },
    });
    const nextRes = await nextRouteGet(forgedReq);
    assert.equal(nextRes.status, 200);
  });

  test("free plan month count uses the confirmed business time zone", async () => {
    const { monthStartIso } = await import("../src/lib/dates.js");
    const utcStart = monthStartIso({}, new Date("2026-12-01T04:30:00.000Z"));
    assert.equal(utcStart, "2026-12-01T00:00:00.000Z");
    const pacificStart = monthStartIso(
      { timezone: "America/Los_Angeles", timezone_confirmed: true },
      new Date("2026-12-01T04:30:00.000Z"),
    );
    assert.equal(pacificStart, "2026-11-01T07:00:00.000Z");
    const pacificDecember = monthStartIso(
      { timezone: "America/Los_Angeles", timezone_confirmed: true },
      new Date("2026-12-01T08:30:00.000Z"),
    );
    assert.equal(pacificDecember, "2026-12-01T08:00:00.000Z");
  });

  test("estimate form has phone, email, job site, send choice, Save & Send, and Save Draft", async () => {
    const cookie = await signupAndLogin("send-form@example.com", "Send Form Co");
    const page = await req("/estimates/new", { cookie });
    assert.equal(page.status, 200);
    assert.match(page.text, /name="customer_contact"/);
    assert.match(page.text, /Phone number/);
    assert.match(page.text, /name="customer_email"/);
    assert.match(page.text, /name="job_site"/);
    assert.match(page.text, /name="send_via" value="sms"/);
    assert.match(page.text, /name="send_via" value="email"/);
    assert.match(page.text, /name="send_via" value="both"/);
    assert.match(page.text, /name="intent" value="send"[^>]*>Save &amp; Send/);
    assert.match(page.text, /name="intent" value="draft"[^>]*>Save Draft/);
    assert.doesNotMatch(page.text, /Preview &amp; send/);
  });

  test("job site, phone, and email persist on estimate, public page, and converted invoice", async () => {
    const cookie = await signupAndLogin("send-fields@example.com", "Fields Co");
    const created = await req("/estimates/save", {
      method: "POST",
      cookie,
      form: {
        customer_name: "Pat <Lee>",
        customer_contact: "(512) 555-0142",
        customer_email: "pat@example.com",
        job_site: "124 Oak St, Austin TX <b>gate</b>",
        job_title: "Fence repair",
        intent: "draft",
        send_via: "both",
        item_description: "Replace posts",
        item_qty: "2",
        item_unit: "each",
        item_price: "150",
      },
    });
    assert.equal(created.status, 303);
    const location = created.headers.get("location");
    assert.match(location, /^\/estimates\/\d+$/);
    const id = location.split("/").pop();

    const detail = await req(`/estimates/${id}`, { cookie });
    assert.equal(detail.status, 200);
    assert.match(detail.text, /Send Estimate/);
    assert.match(detail.text, /Job site/);
    assert.match(detail.text, /124 Oak St, Austin TX &lt;b&gt;gate&lt;\/b&gt;/);
    assert.doesNotMatch(detail.text, /<b>gate<\/b>/);
    assert.match(detail.text, /Pat &lt;Lee&gt;/);
    assert.match(detail.text, /\(512\) 555-0142/);
    assert.match(detail.text, /pat@example\.com/);
    assert.match(detail.text, /Copy Quote Link/);
    assert.match(detail.text, /href="sms:/);
    assert.match(detail.text, /href="mailto:/);
    assert.match(detail.text, /Text \(SMS\)/);
    const draftApi = await req(`/api/estimates/${id}`, { cookie });
    assert.equal(draftApi.json().estimate.status, "draft");
    assert.equal(draftApi.json().estimate.job_site, "124 Oak St, Austin TX <b>gate</b>");
    assert.equal(draftApi.json().estimate.customer_email, "pat@example.com");

    const edited = await req(`/api/estimates/${id}`, {
      method: "PATCH",
      cookie,
      json: { customer_phone: "5125550199", customer_email: "pat.lee@example.com", job_site: "9 Pine Rd, Austin TX" },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.json().estimate.customer_contact, "5125550199");
    assert.equal(edited.json().estimate.customer_email, "pat.lee@example.com");
    assert.equal(edited.json().estimate.job_site, "9 Pine Rd, Austin TX");
    assert.equal(edited.json().estimate.customer_name, "Pat <Lee>");

    const editPage = await req(`/estimates/${id}/edit`, { cookie });
    assert.match(editPage.text, /value="pat\.lee@example\.com"/);
    assert.match(editPage.text, /value="9 Pine Rd, Austin TX"/);
    assert.match(editPage.text, /value="5125550199"/);

    const token = edited.json().estimate.share_token;
    const closed = await req(`/e/${token}`);
    assert.equal(closed.status, 404);

    for (const channel of ["email", "sms", "both"]) {
      const sent = await req(`/api/estimates/${id}/send`, { method: "POST", cookie, json: { channel } });
      assert.equal(sent.status, 200);
      assert.equal(sent.json().estimate.status, "sent");
      assert.equal(sent.json().estimate.sent_via, channel);
      assert.ok(sent.json().estimate.sent_at);
    }

    const pub = await req(`/e/${token}`);
    assert.equal(pub.status, 200);
    assert.match(pub.text, /Job site/);
    assert.match(pub.text, /9 Pine Rd, Austin TX/);
    assert.doesNotMatch(pub.text, /pat\.lee@example\.com/);
    assert.doesNotMatch(pub.text, /5125550199/);

    const approve = await req(`/e/${token}/approve`, { method: "POST", form: { approver_name: "Pat Lee" , esign_acknowledged: "1" } });
    assert.equal(approve.status, 200);
    const converted = await req(`/api/estimates/${id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(converted.status, 201);
    const invoice = converted.json().invoice;
    assert.equal(invoice.job_site, "9 Pine Rd, Austin TX");
    assert.equal(invoice.customer_email, "pat.lee@example.com");
    const invPage = await req(`/invoices/${invoice.id}`, { cookie });
    assert.match(invPage.text, /9 Pine Rd, Austin TX/);
    const pubInv = await req(`/i/${invoice.share_token}`);
    assert.equal(pubInv.status, 200);
    assert.match(pubInv.text, /Job site/);
    assert.match(pubInv.text, /9 Pine Rd, Austin TX/);
  });

  test("Save & Send opens the send step, marks sent, and missing recipients stay on the form", async () => {
    const cookie = await signupAndLogin("save-send@example.com", "Save Send Co");
    const base = {
      customer_name: "Jordan Kim",
      job_title: "Gutter cleaning",
      item_description: "Clean gutters",
      item_qty: "1",
      item_unit: "",
      item_price: "220",
    };
    const missingEmail = await req("/estimates/save", {
      method: "POST",
      cookie,
      form: { ...base, customer_contact: "5125550100", intent: "send", send_via: "email" },
    });
    assert.equal(missingEmail.status, 400);
    assert.match(missingEmail.text, /Add the customer&#39;s email|Add the customer's email/);
    assert.match(missingEmail.text, /value="Jordan Kim"/);
    assert.match(missingEmail.text, /action="\/estimates\/\d+\/save"/);

    const missingPhone = await req("/estimates/save", {
      method: "POST",
      cookie,
      form: { ...base, customer_email: "jordan@example.com", intent: "send", send_via: "both" },
    });
    assert.equal(missingPhone.status, 400);
    assert.match(missingPhone.text, /phone number/);

    const draftNoContact = await req("/estimates/save", {
      method: "POST",
      cookie,
      form: { ...base, customer_name: "Draft Only", intent: "draft", send_via: "both" },
    });
    assert.equal(draftNoContact.status, 303);
    assert.match(draftNoContact.headers.get("location"), /^\/estimates\/\d+$/);

    const sendBoth = await req("/estimates/save", {
      method: "POST",
      cookie,
      form: {
        ...base,
        customer_name: "Both Channels",
        customer_contact: "5125550100",
        customer_email: "both@example.com",
        job_site: "77 Elm St",
        intent: "send",
        send_via: "both",
      },
    });
    assert.equal(sendBoth.status, 303);
    const bothLocation = sendBoth.headers.get("location");
    assert.match(bothLocation, /^\/estimates\/\d+\?send=both$/);
    const bothPage = await req(bothLocation, { cookie });
    assert.equal(bothPage.status, 200);
    assert.match(bothPage.text, /Estimate saved! Tap below to send:/);
    assert.match(bothPage.text, /1\. Open Text/);
    assert.match(bothPage.text, /2\. Open Email now/);
    assert.match(bothPage.text, /data-banner-sms[^>]*href="sms:/);
    assert.match(bothPage.text, /data-banner-mail[^>]*href="mailto:both@example\.com\?/);
    assert.match(bothPage.text, /Job(?:%20|\+)site(?:%3A|:)(?:%20|\+)77(?:%20|\+)Elm(?:%20|\+)St/);
    assert.match(bothPage.text, /Estimate(?:%20|\+)(?:%23|#)\d+/);
    const bothId = bothLocation.match(/\/estimates\/(\d+)/)[1];
    const bothApi = await req(`/api/estimates/${bothId}`, { cookie });
    assert.equal(bothApi.json().estimate.status, "sent");
    assert.equal(bothApi.json().estimate.sent_via, "both");
    const publicBoth = await req(`/e/${bothApi.json().estimate.share_token}`);
    assert.equal(publicBoth.status, 200);

    const sendEmail = await req(`/estimates/${bothId}/save`, {
      method: "POST",
      cookie,
      form: {
        ...base,
        customer_name: "Both Channels",
        customer_contact: "5125550100",
        customer_email: "both@example.com",
        intent: "send",
        send_via: "email",
      },
    });
    assert.equal(sendEmail.status, 303);
    assert.equal(sendEmail.headers.get("location"), `/estimates/${bothId}?send=email`);
    const emailPage = await req(sendEmail.headers.get("location"), { cookie });
    assert.match(emailPage.text, /Open Email/);
    assert.doesNotMatch(emailPage.text, /1\. Open Text/);

    const xss = await req(`/api/estimates/${bothId}`, {
      method: "PATCH",
      cookie,
      json: { customer_email: '"><script>alert(1)</script>@example.com', job_site: '"><img src=x onerror=alert(1)>' },
    });
    assert.equal(xss.status, 200);
    const xssPage = await req(`/estimates/${bothId}?send=email`, { cookie });
    assert.doesNotMatch(xssPage.text, /<script>alert\(1\)<\/script>/);
    assert.doesNotMatch(xssPage.text, /<img src=x/);
    assert.doesNotMatch(xssPage.text, /mailto:"><script/);
  });
});
