import { after, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb } from "../src/lib/db.js";
import {
  normalizeCustomPaymentMethods,
  normalizePaymentMethodUrl,
  getEffectivePaymentItems,
} from "../src/lib/payments.js";
import { encodeQrMatrix, renderQrSvg } from "../src/lib/qr.js";

function makeReq(path, { method = "GET", cookie = "", json, form } = {}) {
  const headers = new Headers({
    host: "kovaquote.test",
    origin: "http://kovaquote.test",
  });
  if (cookie) headers.set("cookie", cookie);
  if (method !== "GET" && method !== "HEAD") {
    headers.set("sec-fetch-site", "same-origin");
  }
  let body;
  if (json !== undefined) {
    headers.set("content-type", "application/json");
    headers.set("accept", "application/json");
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    headers.set("content-type", "application/x-www-form-urlencoded");
    body = new URLSearchParams(form).toString();
  }
  return new Request(`http://kovaquote.test${path}`, { method, headers, body });
}

async function send(path, opts) {
  const res = await handleRequest(makeReq(path, opts));
  const text = await res.text();
  return {
    status: res.status,
    headers: res.headers,
    text,
    json: () => JSON.parse(text),
  };
}

function sessionCookie(res) {
  const raw = res.headers.get("set-cookie") || "";
  const match = raw.match(/kq_session=[^;]+/);
  return match ? match[0] : "";
}

async function signup(email, businessName = "Summit Plumbing LLC") {
  const res = await send("/signup", {
    method: "POST",
    form: {
      business_name: businessName,
      email,
      password: "Password123!",
    },
  });
  assert.equal(res.status, 200);
  const login = await send("/login", {
    method: "POST",
    form: { email, password: "Password123!" },
  });
  assert.equal(login.status, 303);
  const cookie = sessionCookie(login);
  assert.ok(cookie);
  return cookie;
}

async function createAndConvertInvoice(cookie, customerName = "Alex Homeowner") {
  const estRes = await send("/api/estimates", {
    method: "POST",
    cookie,
    json: {
      customer_name: customerName,
      job_title: "Water heater replacement",
      items: [{ description: "Install 50-gal heater", qty: "1", unit: "job", price: "1450.00" }],
    },
  });
  assert.equal(estRes.status, 201);
  const est = estRes.json().estimate;
  await send(`/api/estimates/${est.id}/mark-sent`, { method: "POST", cookie, json: {} });
  await send(`/e/${est.share_token}/approve`, { method: "POST", form: { approver_name: customerName , esign_acknowledged: "1" } });
  const invRes = await send(`/api/estimates/${est.id}/convert`, { method: "POST", cookie, json: {} });
  assert.equal(invRes.status, 201);
  return invRes.json().invoice;
}

after(async () => {
  await closeLocalDb();
});

describe("customizable payment methods — validation and QR generation", () => {
  it("validates http:// and https:// URLs and rejects unsafe schemes", () => {
    assert.equal(normalizePaymentMethodUrl("https://venmo.com/u/mybiz"), "https://venmo.com/u/mybiz");
    assert.equal(normalizePaymentMethodUrl("http://pay.mybiz.com/invoice"), "http://pay.mybiz.com/invoice");
    assert.equal(normalizePaymentMethodUrl("venmo.com/u/mybiz"), "https://venmo.com/u/mybiz");
    assert.equal(normalizePaymentMethodUrl(""), "");

    assert.throws(() => normalizePaymentMethodUrl("javascript:alert(1)"));
    assert.throws(() => normalizePaymentMethodUrl("JAVASCRIPT:alert(1)"));
    assert.throws(() => normalizePaymentMethodUrl("data:text/html,<script>alert(1)</script>"));
    assert.throws(() => normalizePaymentMethodUrl("vbscript:msgbox(1)"));
    assert.throws(() => normalizePaymentMethodUrl("ftp://example.com/pay"));
    assert.throws(() => normalizePaymentMethodUrl("https://user:pass@example.com/pay"));
    assert.throws(() => normalizePaymentMethodUrl("not a url"));
  });

  it("normalizes structured payment methods and preserves order", () => {
    const items = normalizeCustomPaymentMethods([
      {
        id: "pm_venmo",
        type: "venmo",
        label: "Venmo",
        url: "https://venmo.com/u/summit",
        qr_enabled: true,
        qr_url: "https://venmo.com/code?user_id=12345",
        instructions: "@summit",
      },
      { label: "", url: "", instructions: "" }, // blank row ignored
      {
        id: "pm_check",
        type: "check",
        label: "Check",
        url: "",
        qr_enabled: false,
        instructions: "Make checks payable to Summit Plumbing LLC",
      },
    ]);
    assert.equal(items.length, 2);
    assert.equal(items[0].order, 0);
    assert.equal(items[0].qr_enabled, true);
    assert.equal(items[0].qr_url, "https://venmo.com/code?user_id=12345");
    assert.equal(items[1].order, 1);
    assert.equal(items[1].label, "Check");
    assert.equal(items[1].url, "");
  });

  it("generates a valid local QR matrix and XSS-safe inline SVG", () => {
    const url = "https://venmo.com/u/summit";
    const matrix = encodeQrMatrix(url);
    assert.ok(matrix);
    assert.equal(matrix.size, matrix.version * 4 + 17);
    // Verify top-left 7x7 finder outer border is dark and separator is light
    for (let i = 0; i < 7; i++) {
      assert.equal(matrix.modules[0][i], 1);
      assert.equal(matrix.modules[6][i], 1);
      assert.equal(matrix.modules[i][0], 1);
      assert.equal(matrix.modules[i][6], 1);
    }
    assert.equal(matrix.modules[matrix.size - 8][8], 1); // dark module

    const svg = renderQrSvg(url, { label: 'Scan "Venmo" <script>' });
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.match(svg, /class="pay-qr-svg"/);
    assert.match(svg, /<path fill="#141817" d="M/);
    assert.doesNotMatch(svg, /<script>/);
    assert.match(svg, /&lt;script&gt;/);
  });
});

describe("customizable payment methods — API, Settings UI, and Public Invoice rendering", () => {
  it("requires authentication for /api/settings/payments", async () => {
    const unauthGet = await send("/api/settings/payments");
    assert.equal(unauthGet.status, 401);

    const unauthPost = await send("/api/settings/payments", {
      method: "POST",
      json: { payment_methods: [] },
    });
    assert.equal(unauthPost.status, 401);
  });

  it("saves multiple customizable methods (Venmo + QR, Square link + QR, Zelle text, Check text) and renders them on public invoices", async () => {
    const cookie = await signup("paycustom@example.com", "Summit Plumbing LLC");

    const putRes = await send("/api/settings/payments", {
      method: "PUT",
      cookie,
      json: {
        payment_instructions: "Please include your invoice number in the payment memo.",
        payment_methods: [
          {
            id: "venmo_1",
            type: "venmo",
            label: "Venmo",
            url: "https://venmo.com/u/summitplumbing",
            qr_enabled: true,
            qr_url: "https://venmo.com/code?user_id=987654",
            instructions: "@summitplumbing",
          },
          {
            id: "square_1",
            type: "card_link",
            label: "Pay by Card (Square)",
            url: "https://square.link/u/summit123",
            qr_enabled: true,
            instructions: "Card or Apple Pay online",
          },
          {
            id: "zelle_1",
            type: "zelle",
            label: "Zelle",
            url: "",
            qr_enabled: false,
            instructions: "pay@summitplumbing.com",
          },
          {
            id: "check_1",
            type: "check",
            label: "Check",
            url: "",
            qr_enabled: false,
            instructions: "Make payable to Summit Plumbing LLC",
          },
        ],
      },
    });
    assert.equal(putRes.status, 200);
    const saved = putRes.json();
    assert.equal(saved.payment_methods.length, 4);
    assert.equal(saved.payment_instructions, "Please include your invoice number in the payment memo.");

    const getRes = await send("/api/settings/payments", { cookie });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.json().payment_methods.length, 4);

    // Create invoice and check public view
    const invoice = await createAndConvertInvoice(cookie, "Jordan Customer");
    const pubRes = await send(`/i/${invoice.share_token}`);
    assert.equal(pubRes.status, 200);

    // General instructions + Ways to pay
    assert.match(pubRes.text, /How to pay:/);
    assert.ok(pubRes.text.includes("Please include your invoice number in the payment memo."));
    assert.match(pubRes.text, /Ways to pay/);

    // Clickable safe links with target="_blank" rel="noopener noreferrer"
    assert.ok(pubRes.text.includes('href="https://venmo.com/u/summitplumbing" target="_blank" rel="noopener noreferrer"'));
    assert.ok(pubRes.text.includes('href="https://square.link/u/summit123" target="_blank" rel="noopener noreferrer"'));

    // Exactly 2 inline SVG QR codes (Venmo + Square; NOT Zelle or Check)
    const qrMatches = pubRes.text.match(/class="pay-qr-svg"/g) || [];
    assert.equal(qrMatches.length, 2);
    assert.match(pubRes.text, /aria-label="Scan to pay with Venmo"/);
    assert.ok(pubRes.text.includes('aria-label="Scan to pay with Pay by Card (Square)"'));

    // Plain text methods
    assert.ok(pubRes.text.includes("pay@summitplumbing.com"));
    assert.match(pubRes.text, /Make payable to Summit Plumbing LLC/);

    // Zero inline scripts
    assert.doesNotMatch(pubRes.text, /<script(?![^>]*src=)/i);
  });

  it("rejects javascript: and data: payment URLs and escapes XSS in labels and notes", async () => {
    const cookie = await signup("payxss@example.com", "Safe Pay Co");

    const badJs = await send("/api/settings/payments", {
      method: "POST",
      cookie,
      json: {
        payment_methods: [
          { type: "custom", label: "Bad Link", url: "javascript:alert(1)", qr_enabled: true },
        ],
      },
    });
    assert.equal(badJs.status, 400);

    const badData = await send("/settings/payments", {
      method: "POST",
      cookie,
      form: {
        payment_instructions: "Pay online",
        payment_methods_json: JSON.stringify([
          { type: "custom", label: "Bad QR", url: "https://example.com/pay", qr_enabled: true, qr_url: "data:text/html,<script>alert(1)</script>" },
        ]),
      },
    });
    assert.equal(badData.status, 400);

    // Save XSS payload in label & instructions — must be HTML-escaped on invoice
    const xssSave = await send("/api/settings/payments", {
      method: "POST",
      cookie,
      json: {
        payment_instructions: '<b>Note</b> <script>alert("x")</script>',
        payment_methods: [
          {
            type: "custom",
            label: '<img src=x onerror=alert(1)> Pay',
            url: "https://example.com/pay?a=1&b=2",
            qr_enabled: true,
            instructions: '<script>alert("note")</script>',
          },
        ],
      },
    });
    assert.equal(xssSave.status, 200);
    const invoice = await createAndConvertInvoice(cookie, "XSS Check");
    const pubRes = await send(`/i/${invoice.share_token}`);
    assert.equal(pubRes.status, 200);
    assert.doesNotMatch(pubRes.text, /<img src=x onerror/i);
    assert.doesNotMatch(pubRes.text, /<script>alert/i);
    assert.ok(pubRes.text.includes("&lt;img src=x onerror=alert(1)&gt; Pay"));
  });

  it("supports reordering, removing methods, and text-only backwards compatibility", async () => {
    const cookie = await signup("payorder@example.com", "Order Pay Co");

    // 1. Save two methods in order [Venmo, Cash App]
    const save1 = await send("/settings/payments", {
      method: "POST",
      cookie,
      form: {
        payment_instructions: "",
        payment_methods_json: JSON.stringify([
          { id: "m1", type: "venmo", label: "Venmo First", url: "https://venmo.com/u/orderco", qr_enabled: false, instructions: "@orderco" },
          { id: "m2", type: "cashapp", label: "Cash App Second", url: "https://cash.app/$orderco", qr_enabled: false, instructions: "$orderco" },
        ]),
      },
    });
    assert.equal(save1.status, 200);
    assert.ok(save1.text.includes("Payment settings saved."));

    const inv1 = await createAndConvertInvoice(cookie, "First Customer");
    const pub1 = await send(`/i/${inv1.share_token}`);
    assert.ok(pub1.text.indexOf("Venmo First") < pub1.text.indexOf("Cash App Second"));
    // General instructions was blank, so no empty "How to pay:" line
    assert.doesNotMatch(pub1.text, /How to pay:/);

    // 2. Reorder to [Cash App, Venmo]
    const save2 = await send("/api/settings/payments", {
      method: "PUT",
      cookie,
      json: {
        payment_instructions: "",
        payment_methods: [
          { id: "m2", type: "cashapp", label: "Cash App First Now", url: "https://cash.app/$orderco", qr_enabled: false, instructions: "$orderco" },
          { id: "m1", type: "venmo", label: "Venmo Second Now", url: "https://venmo.com/u/orderco", qr_enabled: false, instructions: "@orderco" },
        ],
      },
    });
    assert.equal(save2.status, 200);

    const inv2 = await createAndConvertInvoice(cookie, "Second Customer");
    const pub2 = await send(`/i/${inv2.share_token}`);
    assert.ok(pub2.text.indexOf("Cash App First Now") < pub2.text.indexOf("Venmo Second Now"));

    // Existing invoice #1 stayed frozen with its original snapshot
    const pub1Again = await send(`/i/${inv1.share_token}`);
    assert.match(pub1Again.text, /Venmo First/);
    assert.doesNotMatch(pub1Again.text, /Cash App First Now/);

    // 3. Remove all structured methods -> text-only mode
    const textOnly = await send("/api/settings/payments", {
      method: "PUT",
      cookie,
      json: {
        payment_instructions: "Checks payable to Order Pay Co or cash on completion.",
        payment_methods: [],
      },
    });
    assert.equal(textOnly.status, 200);
    assert.equal(textOnly.json().payment_methods.length, 0);

    const inv3 = await createAndConvertInvoice(cookie, "Text Only Customer");
    const pub3 = await send(`/i/${inv3.share_token}`);
    assert.match(pub3.text, /How to pay:/);
    assert.ok(pub3.text.includes("Checks payable to Order Pay Co or cash on completion."));
    assert.doesNotMatch(pub3.text, /Ways to pay/);
  });

  it("getEffectivePaymentItems converts legacy fields seamlessly when structured items are empty", () => {
    const items = getEffectivePaymentItems({
      venmo: "oldshop",
      zelle: "pay@oldshop.com",
      links: ["https://pay.oldshop.com"],
    });
    assert.equal(items.length, 3);
    assert.equal(items[0].label, "Venmo");
    assert.equal(items[0].url, "https://venmo.com/u/oldshop");
    assert.equal(items[1].label, "Zelle");
    assert.equal(items[1].instructions, "pay@oldshop.com");
    assert.equal(items[2].url, "https://pay.oldshop.com/");
  });
});
