import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { sortWorkspaceRows, normalizeWorkspaceSort } from "../src/views/pages.js";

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
    body = new URLSearchParams(form).toString();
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

async function createEstimate(cookie, { customer, title, price = "100", qty = "1" }) {
  const res = await send("/api/estimates", {
    method: "POST",
    cookie,
    json: {
      customer_name: customer,
      customer_contact: "5550001111",
      job_title: title,
      items: [{ description: "Work", qty, unit: "job", price }],
    },
  });
  assert.equal(res.status, 201, res.text);
  return res.json().estimate;
}

async function markSent(cookie, id) {
  const res = await send(`/api/estimates/${id}/mark-sent`, { method: "POST", cookie, json: {} });
  assert.equal(res.status, 200, res.text);
}

async function approveAndConvert(cookie, est) {
  await markSent(cookie, est.id);
  const approve = await send(`/e/${est.share_token}/approve`, { method: "POST", form: { approver_name: "Customer" , esign_acknowledged: "1" } });
  assert.equal(approve.status, 200, approve.text);
  const converted = await send(`/api/estimates/${est.id}/convert`, { method: "POST", cookie, json: {} });
  assert.equal(converted.status, 201, converted.text);
  return converted.json().invoice;
}

function listOrder(html) {
  return [...html.matchAll(/data-doc-number="(\d+)" data-kind="(estimate|invoice)"/g)].map((m) => `${m[2][0]}${m[1]}`);
}

let owner;
let other;

describe("Quote delete, stage edit, and sorting", () => {
  before(async () => {
    owner = await signupAndLogin("quote-owner@example.com", "Owner Plumbing");
    other = await signupAndLogin("quote-other@example.com", "Other Electric");
  });
  after(async () => {
    await closeLocalDb();
  });

  describe("delete", () => {
    it("shows a delete control with confirmation on the estimate page", async () => {
      const est = await createEstimate(owner, { customer: "Delete UI", title: "UI check" });
      const page = await send(`/estimates/${est.id}`, { cookie: owner });
      assert.equal(page.status, 200);
      assert.match(page.text, /<details class="delete-quote">/);
      assert.match(page.text, new RegExp(`action="/estimates/${est.id}/delete"`));
      assert.match(page.text, /name="confirm" value="yes"/);
      assert.doesNotMatch(page.text, /\son[a-z]+="/i);
    });

    it("requires confirmation before deleting from the form", async () => {
      const est = await createEstimate(owner, { customer: "No Confirm", title: "Keep me" });
      const res = await send(`/estimates/${est.id}/delete`, { method: "POST", cookie: owner, form: {} });
      assert.equal(res.status, 400);
      const still = await send(`/api/estimates/${est.id}`, { cookie: owner });
      assert.equal(still.status, 200);
    });

    it("deletes the owner's standalone estimate and its line items, then shows a notice", async () => {
      const est = await createEstimate(owner, { customer: "Standalone", title: "Remove me" });
      const res = await send(`/estimates/${est.id}/delete`, { method: "POST", cookie: owner, form: { confirm: "yes" } });
      assert.equal(res.status, 303);
      assert.equal(res.headers.get("location"), `/estimates?deleted=${est.doc_number}`);
      const gone = await send(`/api/estimates/${est.id}`, { cookie: owner });
      assert.equal(gone.status, 404);
      const items = await sql("SELECT COUNT(*)::int AS n FROM estimate_items WHERE estimate_id = $1", [est.id]);
      assert.equal(Number(items[0].n), 0);
      const list = await send(`/estimates?deleted=${est.doc_number}`, { cookie: owner });
      assert.equal(list.status, 200);
      assert.match(list.text, new RegExp(`Estimate #${est.doc_number} deleted\\.`));
      const page = await send(`/estimates/${est.id}`, { cookie: owner });
      assert.equal(page.status, 404);
    });

    it("deletes a converted estimate, keeps its invoice, and removes approval records", async () => {
      const est = await createEstimate(owner, { customer: "Converted", title: "Invoice stays" });
      const invoice = await approveAndConvert(owner, est);
      const before = await sql("SELECT COUNT(*)::int AS n FROM estimate_approval_records WHERE estimate_id = $1", [est.id]);
      assert.ok(Number(before[0].n) >= 1);
      const res = await send(`/api/estimates/${est.id}`, { method: "DELETE", cookie: owner });
      assert.equal(res.status, 200, res.text);
      assert.equal(res.json().invoice_kept, invoice.id);
      const inv = await send(`/api/invoices/${invoice.id}`, { cookie: owner });
      assert.equal(inv.status, 200);
      assert.equal(inv.json().invoice.estimate_id, null);
      const invPage = await send(`/invoices/${invoice.id}`, { cookie: owner });
      assert.equal(invPage.status, 200);
      const records = await sql("SELECT COUNT(*)::int AS n FROM estimate_approval_records WHERE estimate_id = $1", [est.id]);
      assert.equal(Number(records[0].n), 0);
      const home = await send("/", { cookie: owner });
      assert.equal(home.status, 200);
      assert.match(home.text, /Converted/);
    });

    it("rejects deleting another user's estimate and unauthenticated deletes", async () => {
      const est = await createEstimate(owner, { customer: "Protected", title: "Not yours" });
      const foreignForm = await send(`/estimates/${est.id}/delete`, { method: "POST", cookie: other, form: { confirm: "yes" } });
      assert.equal(foreignForm.status, 404);
      const foreignApi = await send(`/api/estimates/${est.id}`, { method: "DELETE", cookie: other });
      assert.equal(foreignApi.status, 404);
      const foreignPost = await send(`/api/estimates/${est.id}/delete`, { method: "POST", cookie: other, json: {} });
      assert.equal(foreignPost.status, 404);
      const anon = await send(`/estimates/${est.id}/delete`, { method: "POST", form: { confirm: "yes" } });
      assert.equal(anon.status, 303);
      assert.equal(anon.headers.get("location"), "/login");
      const still = await send(`/api/estimates/${est.id}`, { cookie: owner });
      assert.equal(still.status, 200);
    });
  });

  describe("stage editing", () => {
    it("shows the stage selector on the estimate page", async () => {
      const est = await createEstimate(owner, { customer: "Stage UI", title: "Stage" });
      const page = await send(`/estimates/${est.id}`, { cookie: owner });
      assert.match(page.text, new RegExp(`action="/estimates/${est.id}/status"`));
      for (const st of ["draft", "sent", "changes_requested", "accepted", "declined"]) {
        assert.match(page.text, new RegExp(`<option value="${st}"`));
      }
      assert.doesNotMatch(page.text, /<option value="invoiced"/);
    });

    it("moves a quote between valid stages and shows the updated badge", async () => {
      const est = await createEstimate(owner, { customer: "Stage Move", title: "Stages" });
      for (const st of ["sent", "accepted", "changes_requested", "declined", "draft", "sent"]) {
        const res = await send(`/estimates/${est.id}/status`, { method: "POST", cookie: owner, form: { status: st } });
        assert.equal(res.status, 303, `${st}: ${res.text}`);
        assert.equal(res.headers.get("location"), `/estimates/${est.id}?stage=updated`);
        const got = await send(`/api/estimates/${est.id}`, { cookie: owner });
        assert.equal(got.json().estimate.status, st);
      }
      const page = await send(`/estimates/${est.id}?stage=updated`, { cookie: owner });
      assert.match(page.text, /Stage updated\./);
      assert.match(page.text, /status-pill status-sent/);
      const api = await send(`/api/estimates/${est.id}/status`, { method: "PATCH", cookie: owner, json: { status: "accepted" } });
      assert.equal(api.status, 200);
      assert.equal(api.json().estimate.status, "accepted");
      assert.ok(api.json().estimate.approved_at);
    });

    it("rejects invalid stages and marking invoiced without an invoice", async () => {
      const est = await createEstimate(owner, { customer: "Stage Invalid", title: "Stages" });
      for (const bad of ["paid", "approved", "", "<script>", "INVOICED"]) {
        const res = await send(`/api/estimates/${est.id}/status`, { method: "POST", cookie: owner, json: { status: bad } });
        assert.equal(res.status, 400, `${bad}: ${res.text}`);
      }
      const invoiced = await send(`/estimates/${est.id}/status`, { method: "POST", cookie: owner, form: { status: "invoiced" } });
      assert.equal(invoiced.status, 400);
      assert.match(invoiced.text, /turn an accepted estimate into an invoice/i);
      const got = await send(`/api/estimates/${est.id}`, { cookie: owner });
      assert.equal(got.json().estimate.status, "draft");
    });

    it("keeps a converted estimate Invoiced and rejects other users", async () => {
      const est = await createEstimate(owner, { customer: "Stage Converted", title: "Locked" });
      await approveAndConvert(owner, est);
      const page = await send(`/estimates/${est.id}`, { cookie: owner });
      assert.match(page.text, /stays Invoiced/);
      const change = await send(`/api/estimates/${est.id}/status`, { method: "PATCH", cookie: owner, json: { status: "draft" } });
      assert.equal(change.status, 400);
      const foreign = await send(`/api/estimates/${est.id}/status`, { method: "PATCH", cookie: other, json: { status: "sent" } });
      assert.equal(foreign.status, 404);
      const foreignForm = await send(`/estimates/${est.id}/status`, { method: "POST", cookie: other, form: { status: "sent" } });
      assert.equal(foreignForm.status, 404);
      const anon = await send(`/estimates/${est.id}/status`, { method: "POST", form: { status: "sent" } });
      assert.equal(anon.headers.get("location"), "/login");
      const got = await send(`/api/estimates/${est.id}`, { cookie: owner });
      assert.equal(got.json().estimate.status, "invoiced");
    });

    it("rejects another user changing a standalone quote's stage", async () => {
      const est = await createEstimate(owner, { customer: "Stage Protected", title: "Mine" });
      const foreign = await send(`/estimates/${est.id}/status`, { method: "POST", cookie: other, form: { status: "accepted" } });
      assert.equal(foreign.status, 404);
      const got = await send(`/api/estimates/${est.id}`, { cookie: owner });
      assert.equal(got.json().estimate.status, "draft");
    });
  });

  describe("sorting", () => {
    it("sorts numbers numerically, names and titles alphabetically, amounts, dates, and stage", () => {
      const rows = [
        { id: 1, doc_number: 2, customer_name: "bravo", sort_title: "Zinc roof", total_cents: 500, status: "sent", updated_at: "2026-01-02T00:00:00Z" },
        { id: 2, doc_number: 10, customer_name: "Alpha", sort_title: "awning", total_cents: 100, status: "draft", updated_at: "2026-01-03T00:00:00Z" },
        { id: 3, doc_number: 3, customer_name: "charlie", sort_title: "Deck", total_cents: 900, status: "accepted", updated_at: "2026-01-01T00:00:00Z" },
      ];
      const nums = (sort) => sortWorkspaceRows(rows, sort).map((r) => r.doc_number);
      assert.deepEqual(nums("number_asc"), [2, 3, 10]);
      assert.deepEqual(nums("number_desc"), [10, 3, 2]);
      assert.deepEqual(nums("customer_asc"), [10, 2, 3]);
      assert.deepEqual(nums("customer_desc"), [3, 2, 10]);
      assert.deepEqual(nums("title_asc"), [10, 3, 2]);
      assert.deepEqual(nums("title_desc"), [2, 3, 10]);
      assert.deepEqual(nums("amount_desc"), [3, 2, 10]);
      assert.deepEqual(nums("amount_asc"), [10, 2, 3]);
      assert.deepEqual(nums("newest"), [10, 2, 3]);
      assert.deepEqual(nums("oldest"), [3, 2, 10]);
      assert.deepEqual(nums("stage"), [10, 2, 3]);
      assert.equal(normalizeWorkspaceSort("bogus"), "newest");
      assert.equal(normalizeWorkspaceSort(null), "newest");
    });

    it("sorts the list page via ?sort= and keeps the filter", async () => {
      const cookie = await signupAndLogin("quote-sort@example.com", "Sort Co");
      const a = await createEstimate(cookie, { customer: "Zed Plumbing", title: "Beta job", price: "300" });
      const b = await createEstimate(cookie, { customer: "amy Adams", title: "alpha job", price: "50" });
      const c = await createEstimate(cookie, { customer: "Mike Moss", title: "Gamma job", price: "900" });
      // Push doc numbers so a natural sort differs from a text sort if numbering passes 9? Numbers are sequential here.
      await send(`/api/estimates/${b.id}/status`, { method: "POST", cookie, json: { status: "accepted" } });
      await send(`/api/estimates/${c.id}/status`, { method: "POST", cookie, json: { status: "sent" } });

      const order = async (qs) => {
        const res = await send(`/estimates${qs}`, { cookie });
        assert.equal(res.status, 200, qs);
        return listOrder(res.text).map((x) => Number(x.slice(1)));
      };
      assert.deepEqual(await order("?sort=number_asc"), [a.doc_number, b.doc_number, c.doc_number]);
      assert.deepEqual(await order("?sort=number_desc"), [c.doc_number, b.doc_number, a.doc_number]);
      assert.deepEqual(await order("?sort=customer_asc"), [b.doc_number, c.doc_number, a.doc_number]);
      assert.deepEqual(await order("?sort=customer_desc"), [a.doc_number, c.doc_number, b.doc_number]);
      assert.deepEqual(await order("?sort=title_asc"), [b.doc_number, a.doc_number, c.doc_number]);
      assert.deepEqual(await order("?sort=title_desc"), [c.doc_number, a.doc_number, b.doc_number]);
      assert.deepEqual(await order("?sort=amount_desc"), [c.doc_number, a.doc_number, b.doc_number]);
      assert.deepEqual(await order("?sort=amount_asc"), [b.doc_number, a.doc_number, c.doc_number]);
      // stage: draft (a), sent (c), accepted (b)
      assert.deepEqual(await order("?sort=stage"), [a.doc_number, c.doc_number, b.doc_number]);

      const page = await send("/?filter=estimates&sort=customer_asc", { cookie });
      assert.equal(page.status, 200);
      assert.match(page.text, /<option value="customer_asc" selected>/);
      assert.match(page.text, /href="\/\?filter=invoices&sort=customer_asc"/);
      assert.match(page.text, /name="filter" value="estimates"/);
      const invoices = await send("/?filter=invoices&sort=amount_asc", { cookie });
      assert.equal(invoices.status, 200);
      assert.match(invoices.text, /<option value="amount_asc" selected>/);
      const bogus = await send("/?sort=%3Cscript%3E", { cookie });
      assert.equal(bogus.status, 200);
      assert.match(bogus.text, /<option value="newest" selected>/);
      assert.doesNotMatch(bogus.text, /<script>/);
    });

    it("sorts by number naturally when numbers cross digit lengths", async () => {
      const cookie = await signupAndLogin("quote-natural@example.com", "Natural Co");
      await sql("UPDATE users SET next_doc_number = 8 WHERE email = 'quote-natural@example.com'");
      const made = [];
      for (let i = 0; i < 11; i++) made.push(await createEstimate(cookie, { customer: `Cust ${i}`, title: `Job ${i}` }));
      const res = await send("/estimates?sort=number_asc", { cookie });
      const order = listOrder(res.text).map((x) => Number(x.slice(1)));
      const expected = made.map((e) => e.doc_number).sort((x, y) => x - y);
      assert.deepEqual(order, expected);
      const textSorted = [...expected].map(String).sort();
      assert.notDeepEqual(textSorted, expected.map(String), "test data should cross a digit boundary");
    });
  });
});
