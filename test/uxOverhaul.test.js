import { after, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";

function makeReq(path, { method = "GET", cookie = "", json, form } = {}) {
  const headers = new Headers({ host: "kovaquote.test", origin: "http://kovaquote.test" });
  if (cookie) headers.set("cookie", cookie);
  if (method !== "GET" && method !== "HEAD") headers.set("sec-fetch-site", "same-origin");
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
  return new Request(`http://kovaquote.test${path}`, { method, headers, body });
}

async function send(path, opts) {
  const res = await handleRequest(makeReq(path, opts));
  const text = await res.text();
  return { status: res.status, headers: res.headers, text, json: () => JSON.parse(text) };
}

function sessionCookie(res) {
  const raw = res.headers.get("set-cookie") || "";
  const match = raw.match(/kq_session=[^;]+/);
  return match ? match[0] : "";
}

async function signupAndLogin(email, business) {
  const signup = await send("/signup", {
    method: "POST",
    form: { email, password: "strongpassword123", business_name: business },
  });
  assert.equal(signup.status, 303);
    assert.equal(signup.headers.get("location"), "/setup?step=1");
  const login = await send("/login", { method: "POST", form: { email, password: "strongpassword123" } });
  assert.equal(login.status, 303);
  const cookie = sessionCookie(login);
  assert.ok(cookie);
  await sql("UPDATE users SET plan = 'monthly' WHERE email = $1", [email]);
  return cookie;
}

describe("UX Overhaul: Onboarding, Clients, Saved Services, Quote Duplicate/Discount, Standalone & Editable Invoices", () => {
  after(async () => {
    await closeLocalDb();
  });

  it("tracks all 5 onboarding checklist steps live and supports collapse/expand", async () => {
    const cookie = await signupAndLogin("ux-onboard@example.com", "Pine Ridge Services");

    let dash = await send("/", { cookie });
    assert.equal(dash.status, 200);
    assert.match(dash.text, /0 of 5 done/);
    assert.match(dash.text, /How KovaQuote works/);

    // Step 1: Save custom payment options (Square + Cash App + Custom URL)
    const payRes = await send("/settings/payments", {
      method: "POST",
      cookie,
      form: {
        payment_instructions: "Pay by Square link, Cash App, check, or cash (0% cut).",
        payment_methods_json: JSON.stringify([
          { id: "sq1", type: "card_link", label: "Pay via Square", url: "https://square.link/u/pineridge", qr_enabled: true, enabled: true },
          { id: "ca1", type: "cashapp", label: "Cash App", url: "https://cash.app/$pineridge", instructions: "$pineridge", qr_enabled: true, enabled: true },
          { id: "cu1", type: "custom", label: "Portal", url: "https://pay.pineridge.example/invoice", qr_enabled: false, enabled: true },
        ]),
      },
    });
    assert.equal(payRes.status, 200);
    dash = await send("/", { cookie });
    assert.match(dash.text, /1 of 5 done/);

    // Step 2: Add saved service via /services
    const svcCreate = await send("/services", {
      method: "POST",
      cookie,
      form: { description: "Pressure Wash Driveway", unit: "job", price: "225.00" },
    });
    assert.equal(svcCreate.status, 303);
    dash = await send("/", { cookie });
    assert.match(dash.text, /2 of 5 done/);

    // Step 3: Create quote
    const estRes = await send("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Taylor Brooks",
        customer_contact: "555-321-0000",
        job_title: "Driveway Wash",
        items: [{ description: "Pressure Wash Driveway", qty: "1", unit: "job", price: "225.00" }],
      },
    });
    assert.equal(estRes.status, 201);
    const est = estRes.json().estimate;
    dash = await send("/", { cookie });
    assert.match(dash.text, /3 of 5 done/);

    // Step 4: Send quote
    const sentRes = await send(`/api/estimates/${est.id}/send`, { method: "POST", cookie, json: { channel: "sms" } });
    assert.equal(sentRes.status, 200);
    dash = await send("/", { cookie });
    assert.match(dash.text, /4 of 5 done/);

    // Step 5: Approve & convert to invoice
    const pubGet = await send(`/e/${est.share_token}`);
    assert.equal(pubGet.status, 200);
    const approveRes = await send(`/e/${est.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Taylor Brooks", signature_typed: "Taylor Brooks", esign_acknowledged: "1" },
    });
    assert.ok(approveRes.status === 200 || approveRes.status === 303);
    const convRes = await send(`/api/estimates/${est.id}/convert`, { method: "POST", cookie, json: {} });
    assert.equal(convRes.status, 201);
    dash = await send("/", { cookie });
    assert.match(dash.text, /All 5 steps complete/);

    // Collapse and re-expand onboarding guide
    const collapse = await send("/onboarding/toggle", { method: "POST", cookie, form: { dismissed: "1" } });
    assert.equal(collapse.status, 303);
    dash = await send("/", { cookie });
    assert.match(dash.text, /Show setup guide/);

    const expand = await send("/onboarding/toggle", { method: "POST", cookie, form: { dismissed: "0" } });
    assert.equal(expand.status, 303);
    dash = await send("/", { cookie });
    assert.match(dash.text, /Collapse guide/);
  });

  it("supports full Clients CRUD and preserves linked quotes when a client is deleted", async () => {
    const cookie = await signupAndLogin("ux-clients@example.com", "Oak Creek Trades");

    const emptyClients = await send("/clients", { cookie });
    assert.equal(emptyClients.status, 200);
    assert.match(emptyClients.text, /Save your repeat clients/);

    const createRes = await send("/clients", {
      method: "POST",
      cookie,
      form: {
        name: "Morgan Patel",
        phone: "555-777-8888",
        email: "morgan@example.com",
        address: "88 Cedar Ln",
        notes: "Gate code 4421",
      },
    });
    assert.equal(createRes.status, 303);

    const listRes = await send("/clients", { cookie });
    assert.match(listRes.text, /Morgan Patel/);
    assert.match(listRes.text, /Gate code 4421/);
    const idMatch = listRes.text.match(/data-client-id="(\d+)"/);
    assert.ok(idMatch);
    const clientId = idMatch[1];

    // Edit client
    const editPage = await send(`/clients/${clientId}/edit`, { cookie });
    assert.equal(editPage.status, 200);
    const editPost = await send(`/clients/${clientId}/edit`, {
      method: "POST",
      cookie,
      form: {
        name: "Morgan Patel Jr.",
        phone: "555-777-9999",
        email: "morgan2@example.com",
        address: "90 Cedar Ln",
        notes: "Updated note",
      },
    });
    assert.equal(editPost.status, 303);
    const afterEdit = await send("/clients", { cookie });
    assert.match(afterEdit.text, /Morgan Patel Jr\./);

    // Create quote linked to client
    const estRes = await send("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        client_id: clientId,
        customer_name: "Morgan Patel Jr.",
        job_title: "Deck Seal",
        items: [{ description: "Seal deck", qty: "1", unit: "job", price: "400" }],
      },
    });
    assert.equal(estRes.status, 201);
    const estId = estRes.json().estimate.id;

    // Delete client -> quote must remain intact
    const delRes = await send(`/clients/${clientId}/delete`, { method: "POST", cookie, form: {} });
    assert.equal(delRes.status, 303);
    const estCheck = await send(`/api/estimates/${estId}`, { cookie });
    assert.equal(estCheck.status, 200);
    assert.equal(estCheck.json().estimate.customer_name, "Morgan Patel Jr.");
    assert.equal(estCheck.json().estimate.client_id, null);
  });

  it("supports full Saved Services CRUD (create, edit, delete)", async () => {
    const cookie = await signupAndLogin("ux-services@example.com", "Summit Repair");

    const createRes = await send("/services", {
      method: "POST",
      cookie,
      form: { description: "Diagnostic Fee", unit: "visit", price: "85.00" },
    });
    assert.equal(createRes.status, 303);

    const listRes = await send("/services", { cookie });
    assert.match(listRes.text, /Diagnostic Fee/);
    assert.match(listRes.text, /\$85\.00/);
    const idMatch = listRes.text.match(/data-saved-item-id="(\d+)"/);
    assert.ok(idMatch);
    const itemId = idMatch[1];

    // Edit service
    const editRes = await send(`/services/${itemId}/edit`, {
      method: "POST",
      cookie,
      form: { description: "Diagnostic & Safety Check", unit: "visit", price: "99.50" },
    });
    assert.equal(editRes.status, 303);
    const afterEdit = await send("/services", { cookie });
    assert.match(afterEdit.text, /Diagnostic &amp; Safety Check/);
    assert.match(afterEdit.text, /\$99\.50/);

    // Delete service
    const delRes = await send(`/services/${itemId}/delete`, { method: "POST", cookie, form: {} });
    assert.equal(delRes.status, 303);
    const afterDel = await send("/services", { cookie });
    assert.doesNotMatch(afterDel.text, /Diagnostic &amp; Safety Check/);
  });

  it("supports Quote discount, notes, duplicate, and Standalone + Editable + Deletable Invoices", async () => {
    const cookie = await signupAndLogin("ux-docs@example.com", "Harbor Handyman");

    // Quote with discount ($50 off $500 = $450, 10% tax = $45, total = $495)
    const qRes = await send("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Casey Kim",
        job_title: "Fence Repair",
        discount: "50.00",
        tax_percent: "10",
        notes: "Includes hauling old pickets.",
        payment_instructions: "Pay via Square or check.",
        items: [{ description: "Replace 10 pickets", qty: "1", unit: "job", price: "500.00" }],
      },
    });
    assert.equal(qRes.status, 201);
    const q = qRes.json().estimate;
    assert.equal(q.subtotal_cents, 50000);
    assert.equal(q.discount_cents, 5000);
    assert.equal(q.tax_cents, 4500);
    assert.equal(q.total_cents, 49500);
    assert.equal(q.notes, "Includes hauling old pickets.");

    // Quote preview renders stage bar & duplicate button
    const qPrev = await send(`/estimates/${q.id}`, { cookie });
    assert.equal(qPrev.status, 200);
    assert.match(qPrev.text, /What happens next/);
    assert.match(qPrev.text, /Duplicate quote/);
    assert.match(qPrev.text, /-\$50\.00/);

    // Duplicate quote
    const dupRes = await send(`/estimates/${q.id}/duplicate`, { method: "POST", cookie, form: {} });
    assert.equal(dupRes.status, 303);
    const dupLoc = dupRes.headers.get("location") || "";
    const dupMatch = dupLoc.match(/^\/estimates\/(\d+)\/edit$/);
    assert.ok(dupMatch);
    const dupId = Number(dupMatch[1]);
    assert.notEqual(dupId, q.id);
    const dupGet = await send(`/api/estimates/${dupId}`, { cookie });
    assert.equal(dupGet.json().estimate.total_cents, 49500);
    assert.match(dupGet.json().estimate.job_title, /\(Copy\)/);

    // Standalone invoice create
    const newInvPage = await send("/invoices/new", { cookie });
    assert.equal(newInvPage.status, 200);
    assert.match(newInvPage.text, /New standalone invoice/);

    const saveInv = await send("/invoices/save", {
      method: "POST",
      cookie,
      form: {
        customer_name: "Alex Rivera",
        job_title: "Emergency Pipe Patch",
        due_label: "Net 15",
        discount: "20.00",
        tax_percent: "0",
        notes: "Thanks for calling!",
        payment_instructions: "Pay via any link below or check.",
        payment_link_label: "Pay via Stripe Link",
        payment_link: "https://buy.stripe.com/test_abc123",
        status: "unpaid",
        item_description: ["Pipe patch labor"],
        item_qty: ["2"],
        item_unit: ["hr"],
        item_price: ["100.00"],
      },
    });
    assert.equal(saveInv.status, 303);
    const invLoc = saveInv.headers.get("location") || "";
    const invMatch = invLoc.match(/^\/invoices\/(\d+)/);
    assert.ok(invMatch);
    const invId = invMatch[1];

    const invView = await send(`/invoices/${invId}`, { cookie });
    assert.equal(invView.status, 200);
    assert.match(invView.text, /Emergency Pipe Patch/);
    assert.match(invView.text, /\$180\.00/);
    assert.match(invView.text, /Pay via Stripe Link/);
    assert.match(invView.text, /Edit invoice/);
    assert.match(invView.text, /Delete invoice/);

    // Edit standalone invoice
    const editInv = await send(`/invoices/${invId}/save`, {
      method: "POST",
      cookie,
      form: {
        customer_name: "Alex Rivera",
        job_title: "Emergency Pipe Patch + Valve",
        due_label: "Due upon receipt",
        discount: "0",
        tax_percent: "0",
        notes: "Updated with valve part.",
        payment_instructions: "Pay via Square or check.",
        payment_link_label: "Pay via Square",
        payment_link: "https://square.link/u/harbor",
        status: "paid",
        item_description: ["Pipe patch labor", "Brass valve"],
        item_qty: ["2", "1"],
        item_unit: ["hr", "each"],
        item_price: ["100.00", "45.00"],
      },
    });
    assert.equal(editInv.status, 303);
    const invAfterEdit = await send(`/invoices/${invId}`, { cookie });
    assert.match(invAfterEdit.text, /Emergency Pipe Patch \+ Valve/);
    assert.match(invAfterEdit.text, /\$245\.00/);
    assert.match(invAfterEdit.text, /Paid in full/);

    // Delete standalone invoice
    const delInv = await send(`/invoices/${invId}/delete`, { method: "POST", cookie, form: { confirm: "yes" } });
    assert.equal(delInv.status, 303);
    const invMissing = await send(`/invoices/${invId}`, { cookie });
    assert.equal(invMissing.status, 404);
  });
});
