import { after, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import {
  DEFAULT_ACKNOWLEDGMENT_TEXT,
  computeEstimateDiff,
  validateSignatureDataUri,
} from "../src/lib/revisions.js";

// Valid 1x1 transparent PNG data URI for drawn signature tests
const VALID_PNG_SIG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function makeReq(path, { method = "GET", cookie = "", json, form, headers: extra = {} } = {}) {
  const headers = new Headers({
    host: "kovaquote.test",
    origin: "http://kovaquote.test",
    "user-agent": "KovaQuoteTest/1.0",
    ...extra,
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

async function signup(email, businessName) {
  const res = await send("/signup", {
    method: "POST",
    form: {
      email,
      password: "strong-password-123",
      business_name: businessName,
    },
  });
  assert.equal(res.status, 200);
  const login = await send("/login", {
    method: "POST",
    form: { email, password: "strong-password-123" },
  });
  assert.equal(login.status, 303);
  const raw = login.headers.get("set-cookie") || "";
  const match = raw.match(/kq_session=[^;]+/);
  assert.ok(match);
  return match[0];
}

describe("Mid-job quote revisions, same-link approvals, e-signature, and immutable proof copies", () => {
  after(async () => {
    await closeLocalDb();
  });

  it("computes accurate structured diffs for additions, removals, and item edits", () => {
    const prev = {
      job_title: "Deck repair",
      customer_name: "Sam Rivera",
      total_cents: 50000,
      subtotal_cents: 50000,
      tax_rate_bps: 0,
      tax_cents: 0,
      items: [
        { description: "Replace deck boards", qty_thousandths: 1000, unit: "job", unit_price_cents: 35000, line_total_cents: 35000 },
        { description: "Haul away old wood", qty_thousandths: 1000, unit: "load", unit_price_cents: 15000, line_total_cents: 15000 },
      ],
    };
    const curr = {
      job_title: "Deck repair & railing",
      customer_name: "Sam Rivera",
      total_cents: 72000,
      subtotal_cents: 72000,
      tax_rate_bps: 0,
      tax_cents: 0,
      items: [
        { description: "Replace deck boards", qty_thousandths: 2000, unit: "job", unit_price_cents: 25000, line_total_cents: 50000 },
        { description: "Install cedar handrail", qty_thousandths: 1000, unit: "job", unit_price_cents: 22000, line_total_cents: 22000 },
      ],
    };
    const diff = computeEstimateDiff(prev, curr);
    assert.equal(diff.has_changes, true);
    assert.equal(diff.added.length, 1);
    assert.equal(diff.added[0].description, "Install cedar handrail");
    assert.equal(diff.removed.length, 1);
    assert.equal(diff.removed[0].description, "Haul away old wood");
    assert.equal(diff.edited.length, 1);
    assert.equal(diff.edited[0].description, "Replace deck boards");
    assert.equal(diff.edited[0].before.line_total_cents, 35000);
    assert.equal(diff.edited[0].after.line_total_cents, 50000);
    assert.equal(diff.previous_total_cents, 50000);
    assert.equal(diff.new_total_cents, 72000);
    assert.equal(diff.delta_cents, 22000);
  });

  it("validates drawn signature data URIs strictly", () => {
    assert.equal(validateSignatureDataUri(""), null);
    assert.equal(validateSignatureDataUri(null), null);
    assert.equal(validateSignatureDataUri(VALID_PNG_SIG), VALID_PNG_SIG);
    assert.throws(() => validateSignatureDataUri("javascript:alert(1)"), /PNG/);
    assert.throws(() => validateSignatureDataUri("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="), /PNG/);
    assert.throws(() => validateSignatureDataUri("data:image/png;base64,bm90LWEtcG5n"), /valid PNG/);
  });

  it("supports initial e-signed approval, mid-job edits on the same link, change approval, and two immutable proof copies", async () => {
    const cookieA = await signup("rev-owner-a@example.com", "Cedar & Pine Builders");
    const cookieB = await signup("rev-owner-b@example.com", "Other Shop");

    // Create estimate (e-signature defaults to enabled)
    const createRes = await send("/api/estimates", {
      method: "POST",
      cookie: cookieA,
      json: {
        customer_name: "Jordan Blake",
        job_title: "Kitchen sink & valve replacement",
        items: [
          { description: "Under-sink shutoff valves", qty: "2", unit: "ea", price: "95.00" },
          { description: "Sink drain trap kit", qty: "1", unit: "kit", price: "60.00" },
        ],
      },
    });
    assert.equal(createRes.status, 201);
    const est = createRes.json().estimate;
    assert.equal(est.revision, 1);
    assert.equal(est.esignature_enabled, true);
    const originalToken = est.share_token;

    // Mark sent
    const sentRes = await send(`/api/estimates/${est.id}/mark-sent`, { method: "POST", cookie: cookieA, json: {} });
    assert.equal(sentRes.status, 200);

    // Public quote accessible on BOTH /e/<token> and /q/<token>
    const pubE = await send(`/e/${originalToken}`);
    assert.equal(pubE.status, 200);
    assert.match(pubE.text, /Full name \(typed e-signature\)/);
    assert.match(pubE.text, /not being charged anything at this time/i);
    assert.doesNotMatch(pubE.text, /<script[^>]*>[^<]+<\/script>/i); // strict CSP: zero inline scripts

    const pubQ = await send(`/q/${originalToken}`);
    assert.equal(pubQ.status, 200);
    assert.match(pubQ.text, /Kitchen sink &amp; valve replacement/);

    // Validation: missing acknowledgment checkbox must be rejected (400)
    const missingAck = await send(`/q/${originalToken}/approve`, {
      method: "POST",
      form: { approver_name: "Jordan Blake" },
    });
    assert.equal(missingAck.status, 400);
    assert.match(missingAck.text, /acknowledgment/i);

    // Validation: invalid signature data URI must be rejected (400)
    const badSig = await send(`/q/${originalToken}/approve`, {
      method: "POST",
      form: {
        approver_name: "Jordan Blake",
        esign_acknowledged: "1",
        signature_drawn: "data:image/svg+xml;base64,PHN2Zz4=",
      },
    });
    assert.equal(badSig.status, 400);

    // Initial approval with typed name + valid PNG drawn signature + acknowledgment
    const approve1 = await send(`/q/${originalToken}/approve`, {
      method: "POST",
      form: {
        approver_name: "Jordan Blake",
        esign_acknowledged: "1",
        signature_drawn: VALID_PNG_SIG,
      },
    });
    assert.equal(approve1.status, 200);
    assert.match(approve1.text, /Estimate approved/);

    // Verify Rev 1 immutable approval copy saved
    const afterApprove1 = await send(`/api/estimates/${est.id}`, { cookie: cookieA });
    const est1 = afterApprove1.json().estimate;
    assert.equal(est1.status, "accepted");
    assert.equal(est1.revision, 1);
    assert.equal(est1.approval_records.length, 1);
    const rec1 = est1.approval_records[0];
    assert.equal(rec1.approval_type, "initial");
    assert.equal(rec1.revision, 1);
    assert.equal(rec1.esignature_used, true);
    assert.equal(rec1.signature_typed, "Jordan Blake");
    assert.equal(rec1.signature_drawn, VALID_PNG_SIG);
    assert.equal(rec1.acknowledgment_text, DEFAULT_ACKNOWLEDGMENT_TEXT);
    assert.equal(rec1.snapshot.total_cents, 25000);

    // Mid-job edit: ADD one item, REMOVE one item, EDIT one item
    const editRes = await send(`/api/estimates/${est.id}`, {
      method: "PATCH",
      cookie: cookieA,
      json: {
        customer_name: "Jordan Blake",
        job_title: "Kitchen sink, valves & disposal",
        items: [
          { description: "Under-sink shutoff valves", qty: "2", unit: "ea", price: "110.00" }, // edited: $190 -> $220
          // removed: Sink drain trap kit ($60)
          { description: "Garbage disposal install", qty: "1", unit: "unit", price: "240.00" }, // added: $240
        ],
      },
    });
    assert.equal(editRes.status, 200);
    const estRevised = editRes.json().estimate;
    assert.equal(estRevised.share_token, originalToken); // EXACT SAME LINK!
    assert.equal(estRevised.revision, 2);
    assert.equal(estRevised.status, "sent");
    assert.equal(estRevised.changed_after_approval, true);
    assert.equal(estRevised.total_cents, 46000);
    assert.ok(estRevised.pending_diff);
    assert.equal(estRevised.pending_diff.added.length, 1);
    assert.equal(estRevised.pending_diff.removed.length, 1);
    assert.equal(estRevised.pending_diff.edited.length, 1);
    assert.equal(estRevised.pending_diff.previous_total_cents, 25000);
    assert.equal(estRevised.pending_diff.new_total_cents, 46000);
    assert.equal(estRevised.pending_diff.delta_cents, 21000);

    // Customer opens the SAME /q/<token> link and sees the mid-job change summary
    const pubRevised = await send(`/q/${originalToken}`);
    assert.equal(pubRevised.status, 200);
    assert.match(pubRevised.text, /Updated during job — changes since your last approval/);
    assert.match(pubRevised.text, /Garbage disposal install/);
    assert.match(pubRevised.text, /Sink drain trap kit/);
    assert.match(pubRevised.text, /\+\$210\.00/);
    assert.match(pubRevised.text, /Sign &amp; approve changes/);

    // Customer approves mid-job changes on the SAME /q/<token> link
    const approve2 = await send(`/q/${originalToken}/approve`, {
      method: "POST",
      form: {
        approver_name: "Jordan Blake",
        esign_acknowledged: "1",
      },
    });
    assert.equal(approve2.status, 200);

    // Verify TWO distinct immutable approval proof copies exist (Rev 1 untouched + Rev 2 change_order)
    const afterApprove2 = await send(`/api/estimates/${est.id}`, { cookie: cookieA });
    const est2 = afterApprove2.json().estimate;
    assert.equal(est2.status, "accepted");
    assert.equal(est2.revision, 2);
    assert.equal(est2.changed_after_approval, false);
    assert.equal(est2.approval_records.length, 2);

    const latestRec = est2.approval_records[0];
    const initialRec = est2.approval_records[1];
    assert.equal(initialRec.id, rec1.id);
    assert.equal(initialRec.approval_type, "initial");
    assert.equal(initialRec.revision, 1);
    assert.equal(initialRec.snapshot.total_cents, 25000);

    assert.equal(latestRec.approval_type, "change_order");
    assert.equal(latestRec.revision, 2);
    assert.equal(latestRec.snapshot.total_cents, 46000);
    assert.ok(latestRec.diff);
    assert.equal(latestRec.diff.delta_cents, 21000);

    // Owner detail page lists both approval copies with View / Print proof copy buttons
    const ownerDetail = await send(`/estimates/${est.id}`, { cookie: cookieA });
    assert.equal(ownerDetail.status, 200);
    assert.match(ownerDetail.text, /Approval copies &amp; signatures/);
    assert.match(ownerDetail.text, /Initial quote approval — Rev 1/);
    assert.match(ownerDetail.text, /Mid-job change approval — Rev 2/);
    assert.match(ownerDetail.text, /Edit quote \/ add changes/);

    // Owner proof copy page renders cleanly for both Rev 1 and Rev 2
    const proof1 = await send(`/estimates/${est.id}/approvals/${initialRec.id}`, { cookie: cookieA });
    assert.equal(proof1.status, 200);
    assert.match(proof1.text, /Approval proof copy/);
    assert.match(proof1.text, /Initial Quote Approval/);
    assert.match(proof1.text, /Sink drain trap kit/);
    assert.match(proof1.text, /data:image\/png;base64,/);
    assert.match(proof1.text, /Print \/ Save PDF/);

    const proof2 = await send(`/estimates/${est.id}/approvals/${latestRec.id}`, { cookie: cookieA });
    assert.equal(proof2.status, 200);
    assert.match(proof2.text, /Mid-Job Change Order Approval/);
    assert.match(proof2.text, /Approved mid-job changes/);
    assert.match(proof2.text, /Garbage disposal install/);
    assert.match(proof2.text, /\+\$210\.00/);

    // Strict owner-only access control on /estimates/:id/approvals/:approvalId
    const unauthHtml = await send(`/estimates/${est.id}/approvals/${initialRec.id}`);
    assert.equal(unauthHtml.status, 303);
    assert.equal(unauthHtml.headers.get("location"), "/login");

    const unauthApi = await send(`/api/estimates/${est.id}/approvals/${initialRec.id}`, {
      headers: { accept: "application/json" },
    });
    assert.equal(unauthApi.status, 401);

    const otherOwnerHtml = await send(`/estimates/${est.id}/approvals/${initialRec.id}`, { cookie: cookieB });
    assert.equal(otherOwnerHtml.status, 404);

    const otherOwnerApi = await send(`/api/estimates/${est.id}/approvals/${initialRec.id}`, { cookie: cookieB });
    assert.equal(otherOwnerApi.status, 404);
  });

  it("supports e-signature toggle off mode (per-quote and business default in Settings)", async () => {
    const cookie = await signup("rev-toggle@example.com", "Simple Trades Co");

    // Disable e-signature default in Settings
    const saveSet = await send("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Simple Trades Co",
        esignature_default: "0",
      },
    });
    assert.equal(saveSet.status, 200);

    // New quote inherits esignature_enabled = false
    const created = await send("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Taylor Brooks",
        job_title: "Fence post reset",
        items: [{ description: "Reset fence post", qty: "1", unit: "post", price: "120.00" }],
      },
    });
    assert.equal(created.status, 201);
    const est = created.json().estimate;
    assert.equal(est.esignature_enabled, false);

    await send(`/api/estimates/${est.id}/mark-sent`, { method: "POST", cookie, json: {} });

    // Customer page does not require acknowledgment checkbox when e-signature is off
    const pub = await send(`/e/${est.share_token}`);
    assert.equal(pub.status, 200);
    assert.doesNotMatch(pub.text, /name="esign_acknowledged"/);

    // Customer can approve without esign_acknowledged and proof copy is still saved
    const approved = await send(`/e/${est.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Taylor Brooks" },
    });
    assert.equal(approved.status, 200);

    const check = await send(`/api/estimates/${est.id}`, { cookie });
    const saved = check.json().estimate;
    assert.equal(saved.status, "accepted");
    assert.equal(saved.approval_records.length, 1);
    assert.equal(saved.approval_records[0].esignature_used, false);
    assert.equal(saved.approval_records[0].approver_name, "Taylor Brooks");
    assert.equal(saved.approval_records[0].snapshot.total_cents, 12000);
  });
});
