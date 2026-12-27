import { after, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb } from "../src/lib/db.js";
import { estimateSendMessage } from "../src/views/html.js";
import {
  buildAndroidSmsHref,
  buildImessageHref,
  buildMessengerHref,
  buildSafeMailtoHref,
  buildSendPayloads,
  buildWhatsAppHref,
  DEFAULT_MESSAGE_SETTINGS,
  parseMessageSettings,
  renderCustomerMessage,
} from "../src/lib/messages.js";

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

describe("Customer message customization & multi-channel send", () => {
  after(async () => {
    await closeLocalDb();
  });

  it("default rendering matches the existing estimateSendMessage format byte-for-byte", () => {
    const legacy = estimateSendMessage({
      customerName: "Jane Doe",
      businessName: "Apex Plumbing",
      docNumber: 1001,
      jobSite: "77 Elm St",
      totalLabel: "$450.00",
      shareUrl: "https://kovaquote.com/e/abc123",
    });

    const rendered = renderCustomerMessage({
      channel: "sms",
      settings: DEFAULT_MESSAGE_SETTINGS,
      docType: "estimate",
      customerName: "Jane Doe",
      businessName: "Apex Plumbing",
      docNumber: 1001,
      jobSite: "77 Elm St",
      totalLabel: "$450.00",
      shareUrl: "https://kovaquote.com/e/abc123",
    });

    assert.equal(rendered.body, legacy);

    const email = renderCustomerMessage({
      channel: "email",
      settings: DEFAULT_MESSAGE_SETTINGS,
      docType: "estimate",
      customerName: "Jane Doe",
      businessName: "Apex Plumbing",
      docNumber: 1001,
      jobSite: "77 Elm St",
      totalLabel: "$450.00",
      shareUrl: "https://kovaquote.com/e/abc123",
    });
    assert.equal(email.subject, "Estimate #1001 from Apex Plumbing");
    assert.equal(email.body, legacy);
  });

  it("respects every toggle independently for Text and Email", () => {
    const settings = parseMessageSettings({
      sms: {
        include_price: false,
        include_job_site: false,
        include_number: false,
        include_date: true,
        include_business_phone: true,
        include_notes: true,
        include_link: true,
      },
      email: {
        include_price: true,
        include_job_site: true,
        include_number: true,
        include_date: true,
        include_business_phone: true,
        include_notes: false,
        include_link: false,
      },
    });

    const sample = {
      docType: "estimate",
      customerName: "Sam",
      businessName: "Ridge Electric",
      businessPhone: "(512) 555-0199",
      docNumber: 1044,
      jobTitle: "Panel upgrade",
      jobSite: "14 Oak Ln",
      totalLabel: "$2,200.00",
      validUntil: "2027-02-01",
      notes: "City permit billed separately",
      shareUrl: "https://kovaquote.com/e/tok123",
    };

    const sms = renderCustomerMessage({ channel: "sms", settings, ...sample });
    assert.doesNotMatch(sms.body, /#1044/);
    assert.doesNotMatch(sms.body, /\$2,200\.00/);
    assert.doesNotMatch(sms.body, /14 Oak Ln/);
    assert.match(sms.body, /Job: Panel upgrade/);
    assert.match(sms.body, /Notes: City permit billed separately/);
    assert.match(sms.body, /Valid until: Feb 1, 2027/);
    assert.match(sms.body, /\(512\) 555-0199/);
    assert.ok(sms.body.includes("https://kovaquote.com/e/tok123"));

    const email = renderCustomerMessage({ channel: "email", settings, ...sample });
    assert.equal(email.subject, "Estimate #1044 from Ridge Electric");
    assert.match(email.body, /#1044/);
    assert.match(email.body, /Job site: 14 Oak Ln/);
    assert.match(email.body, /Total: \$2,200\.00/);
    assert.match(email.body, /Valid until: Feb 1, 2027/);
    assert.match(email.body, /\(512\) 555-0199/);
    assert.doesNotMatch(email.body, /Panel upgrade/);
    assert.ok(!email.body.includes("https://kovaquote.com/e/tok123"));
  });

  it("renders blanket custom templates with merge placeholders for Text and Email", () => {
    const settings = parseMessageSettings({
      sms: {
        template:
          "Hey {{customer_name}}, {{business_name}} quote {{number}} for {{job_title}} at {{job_site}}: {{total}} (good through {{valid_until}}). Tap to approve: {{quote_link}} — Call {{business_phone}}",
        include_price: true,
        include_job_site: true,
        include_number: true,
        include_date: true,
        include_business_phone: true,
        include_notes: true,
        include_link: true,
      },
      email: {
        subject_template: "{{business_name}} · {{job_title}} ({{number}})",
        template: "Hello {{customer_name}},\nTotal: {{total}}\nDue: {{due_date}}\nLink: {{quote_link}}",
        include_price: true,
        include_job_site: true,
        include_number: true,
        include_date: true,
        include_business_phone: false,
        include_notes: false,
        include_link: true,
      },
    });

    const sms = renderCustomerMessage({
      channel: "sms",
      settings,
      docType: "estimate",
      customerName: "Chris",
      businessName: "Northstar HVAC",
      businessPhone: "555-0102",
      docNumber: 1088,
      jobTitle: "AC tune-up",
      jobSite: "90 Pine Rd",
      totalLabel: "$189.00",
      validUntil: "2027-03-10",
      shareUrl: "https://kovaquote.com/e/xyz",
    });

    assert.equal(
      sms.body,
      "Hey Chris, Northstar HVAC quote #1088 for AC tune-up at 90 Pine Rd: $189.00 (good through Mar 10, 2027). Tap to approve: https://kovaquote.com/e/xyz — Call 555-0102",
    );

    const invEmail = renderCustomerMessage({
      channel: "email",
      settings,
      docType: "invoice",
      customerName: "Chris",
      businessName: "Northstar HVAC",
      docNumber: 1088,
      jobTitle: "AC tune-up",
      totalLabel: "$189.00",
      dueDate: "Net 15",
      shareUrl: "https://kovaquote.com/i/xyz",
    });

    assert.equal(invEmail.subject, "Northstar HVAC · AC tune-up (#1088)");
    assert.equal(invEmail.body, "Hello Chris,\nTotal: $189.00\nDue: Net 15\nLink: https://kovaquote.com/i/xyz");
  });

  it("generates accurate multi-channel URIs for iMessage, Android SMS, Messenger, WhatsApp, and Email", () => {
    const imsg = buildImessageHref("(512) 555-0100", "Hello there");
    assert.equal(imsg, "sms:5125550100&body=Hello%20there");

    const imsgNoPhone = buildImessageHref("", "Hello there");
    assert.equal(imsgNoPhone, "sms:&body=Hello%20there");

    const android = buildAndroidSmsHref("(512) 555-0100", "Hello there");
    assert.equal(android, "sms:5125550100?body=Hello%20there");

    const waUs = buildWhatsAppHref("(512) 555-0100", "Quote link");
    assert.equal(waUs, "https://wa.me/15125550100?text=Quote%20link");

    const waIntl = buildWhatsAppHref("+44 20 7946 0958", "Quote link");
    assert.equal(waIntl, "https://wa.me/442079460958?text=Quote%20link");

    const waNoPhone = buildWhatsAppHref("", "Quote link");
    assert.equal(waNoPhone, "https://api.whatsapp.com/send?text=Quote%20link");

    assert.equal(buildMessengerHref(), "https://www.messenger.com/new");

    const mail = buildSafeMailtoHref("client@example.com", "Estimate #1001", "Line 1");
    assert.equal(mail, "mailto:client@example.com?subject=Estimate%20%231001&body=Line%201");

    const payloads = buildSendPayloads({
      user: { business_name: "Oak Carpentry", business_phone: "512-555-0188", message_settings: DEFAULT_MESSAGE_SETTINGS },
      docType: "estimate",
      doc: {
        doc_number: 1002,
        customer_name: "Taylor",
        customer_contact: "512-555-0144",
        customer_email: "taylor@example.com",
        job_title: "Deck repair",
        job_site: "22 Cedar Ave",
        valid_until: "2027-04-01",
      },
      totalLabel: "$950.00",
      shareUrl: "https://kovaquote.com/e/tok99",
    });
    assert.match(payloads.imessageHref, /^sms:5125550144&body=/);
    assert.ok(payloads.androidSmsHref.startsWith("sms:5125550144?body="));
    assert.ok(payloads.whatsappHref.startsWith("https://wa.me/15125550144?text="));
    assert.equal(payloads.messengerHref, "https://www.messenger.com/new");
    assert.ok(payloads.mailtoHref.startsWith("mailto:taylor@example.com?subject="));
  });

  it("enforces auth, persists settings across reloads, supports reset, escapes XSS, and tracks multi-channel sends", async () => {
    // 1. Unauthenticated requests blocked
    const unauthGet = await send("/api/settings/messages");
    assert.equal(unauthGet.status, 401);
    const unauthPost = await send("/api/settings/messages", {
      method: "POST",
      json: { sms: { include_price: false } },
    });
    assert.equal(unauthPost.status, 401);
    const unauthForm = await send("/settings/messages", {
      method: "POST",
      form: { sms_form_present: "1", sms_template: "Hi" },
    });
    assert.equal(unauthForm.status, 303);
    assert.equal(unauthForm.headers.get("location"), "/login");

    // 2. Sign up a fresh contractor account
    const signup = await send("/signup", {
      method: "POST",
      form: {
        email: "messages-test@example.com",
        password: "strongpassword123",
        business_name: "Summit Roofing",
      },
    });
    assert.equal(signup.status, 303);
    assert.equal(signup.headers.get("location"), "/setup?step=1");
    const login = await send("/login", {
      method: "POST",
      form: {
        email: "messages-test@example.com",
        password: "strongpassword123",
      },
    });
    assert.equal(login.status, 303);
    const cookie = sessionCookie(login);
    assert.ok(cookie);

    // 3. Save business phone via /settings
    const saveBiz = await send("/settings", {
      method: "POST",
      cookie,
      form: {
        business_name: "Summit Roofing",
        business_phone: "(512) 555-7777",
        payment_instructions: "Check or Zelle.",
        timezone: "America/Los_Angeles",
      },
    });
    assert.equal(saveBiz.status, 200);
    assert.ok(saveBiz.text.includes("(512) 555-7777"));

    // 4. Save custom blanket templates & toggles via HTML form /settings/messages
    const saveMsgs = await send("/settings/messages", {
      method: "POST",
      cookie,
      form: {
        sms_form_present: "1",
        email_form_present: "1",
        sms_template: "Hi {{customer_name}}, Summit quote {{number}} — {{quote_link}} ({{business_phone}})",
        sms_include_number: "1",
        sms_include_business_phone: "1",
        sms_include_link: "1",
        // omit sms_include_price & sms_include_job_site -> false
        email_subject_template: "Quote {{number}} for {{job_title}}",
        email_template: "Hello {{customer_name}}, here is {{total}} at {{job_site}}: {{quote_link}}",
        email_include_price: "1",
        email_include_job_site: "1",
        email_include_number: "1",
        email_include_link: "1",
      },
    });
    assert.equal(saveMsgs.status, 200);
    assert.match(saveMsgs.text, /Message settings saved./);

    // 5. Verify persistence via JSON API
    const apiSettings = await send("/api/settings/messages", { cookie });
    assert.equal(apiSettings.status, 200);
    const data = apiSettings.json();
    assert.equal(data.business_phone, "(512) 555-7777");
    assert.equal(data.message_settings.sms.include_price, false);
    assert.equal(data.message_settings.sms.include_business_phone, true);
    assert.equal(data.message_settings.email.include_price, true);
    assert.equal(data.message_settings.email.subject_template, "Quote {{number}} for {{job_title}}");

    // 6. Create an estimate and verify its preview page renders the customized message + all channels
    const estRes = await send("/api/estimates", {
      method: "POST",
      cookie,
      json: {
        customer_name: "Jordan Lee",
        customer_contact: "512-555-0123",
        customer_email: "jordan@example.com",
        job_title: "Ridge cap repair",
        job_site: "400 Maple St",
        items: [{ description: "Roof repair", qty: "1", unit: "job", price: "650" }],
      },
    });
    assert.equal(estRes.status, 201);
    const est = estRes.json().estimate;

    const estPage = await send(`/estimates/${est.id}`, { cookie });
    assert.equal(estPage.status, 200);
    assert.match(estPage.text, /data-channel-launch="imessage"/);
    assert.match(estPage.text, /data-channel-launch="android_sms"/);
    assert.match(estPage.text, /data-channel-launch="messenger"/);
    assert.match(estPage.text, /data-channel-launch="whatsapp"/);
    assert.match(estPage.text, /data-channel-launch="email"/);
    assert.match(estPage.text, /data-channel-launch="copy"/);
    assert.match(estPage.text, /data-channel-launch="native_share"/);
    assert.match(estPage.text, /sms:5125550123&amp;body=/);
    assert.ok(estPage.text.includes("sms:5125550123?body="));
    assert.ok(estPage.text.includes("https://wa.me/15125550123?text="));
    assert.match(estPage.text, /Summit%20quote%20%23/);
    assert.ok(estPage.text.includes("Quote%20%231001%20for%20Ridge%20cap%20repair"));
    assert.ok(estPage.text.includes("/settings#customer-messages"));

    // 7. Track multi-channel sends on estimate & invoice
    for (const ch of ["imessage", "android_sms", "messenger", "whatsapp", "copy", "native_share"]) {
      const sent = await send(`/api/estimates/${est.id}/send`, {
        method: "POST",
        cookie,
        json: { channel: ch },
      });
      assert.equal(sent.status, 200);
      assert.equal(sent.json().estimate.sent_via, ch);
    }

    // Approve & convert to invoice, then verify Invoice multi-channel UI & send tracking
    const approve = await send(`/e/${est.share_token}/approve`, {
      method: "POST",
      form: { approver_name: "Jordan Lee" , esign_acknowledged: "1" },
    });
    assert.equal(approve.status, 200);

    const convert = await send(`/api/estimates/${est.id}/convert`, { method: "POST", cookie });
    assert.equal(convert.status, 201);
    const inv = convert.json().invoice;

    const invPage = await send(`/invoices/${inv.id}`, { cookie });
    assert.equal(invPage.status, 200);
    assert.match(invPage.text, /Send Invoice/);
    assert.match(invPage.text, /data-channel-launch="imessage"/);
    assert.match(invPage.text, /data-channel-launch="android_sms"/);
    assert.match(invPage.text, /data-channel-launch="messenger"/);
    assert.match(invPage.text, /data-channel-launch="whatsapp"/);

    const invSent = await send(`/api/invoices/${inv.id}/send`, {
      method: "POST",
      cookie,
      json: { channel: "whatsapp" },
    });
    assert.equal(invSent.status, 200);
    assert.equal(invSent.json().invoice.sent_via, "whatsapp");

    // 8. XSS protection in custom templates
    const xssSave = await send("/api/settings/messages", {
      method: "PATCH",
      cookie,
      json: {
        sms: { template: '"><script>alert(1)</script> {{quote_link}}' },
        email: { subject_template: '<img src=x onerror=alert(1)>', template: "<b>Hi</b> {{quote_link}}" },
      },
    });
    assert.equal(xssSave.status, 200);
    const settingsPage = await send("/settings", { cookie });
    assert.equal(settingsPage.status, 200);
    assert.ok(!settingsPage.text.includes("<script>alert(1)</script>"));
    assert.ok(!settingsPage.text.includes("<img src=x onerror=alert(1)>"));

    // 9. Reset to default via form
    const resetSms = await send("/settings/messages", {
      method: "POST",
      cookie,
      form: { reset: "sms" },
    });
    assert.equal(resetSms.status, 200);
    assert.match(resetSms.text, /Message settings reset to default./);
    const afterReset = await send("/api/settings/messages", { cookie });
    assert.equal(afterReset.json().message_settings.sms.template, "");
    assert.equal(afterReset.json().message_settings.sms.include_price, true);
    // Email template should remain untouched when only resetting SMS
    assert.equal(afterReset.json().message_settings.email.subject_template, "<img src=x onerror=alert(1)>");
  });
});
