import { describe, it, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";
process.env.OWNER_DASHBOARD_KEY = "test-owner-passcode-kb8";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { isBotUserAgent, isSocialInAppBrowser } from "../src/lib/analytics.js";
import { backfillReferralCodes, ensureReferralCode } from "../src/lib/referrals.js";
import { getOwnerOverview } from "../src/lib/ownerData.js";

const BASE = "http://kovaquote.test";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1";

async function send(path, { method = "GET", headers = {}, json, form, cookie } = {}) {
  const h = new Headers({ host: "kovaquote.test", "user-agent": UA, ...headers });
  if (cookie) h.set("cookie", cookie);
  if (method !== "GET" && method !== "HEAD" && !h.has("sec-fetch-site")) h.set("sec-fetch-site", "same-origin");
  let body;
  if (json !== undefined) {
    h.set("content-type", "application/json");
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    h.set("content-type", "application/x-www-form-urlencoded");
    body = new URLSearchParams(form).toString();
  }
  return handleRequest(new Request(BASE + path, { method, headers: h, body }));
}

function cookieFrom(res, name) {
  const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [res.headers.get("set-cookie") || ""];
  for (const c of cookies) {
    const m = String(c).match(new RegExp(name + "=([^;]+)"));
    if (m) return decodeURIComponent(m[1]);
  }
  return "";
}

async function signup(email, extra = {}) {
  const res = await send("/signup", {
    method: "POST",
    form: { email, password: "correct horse battery", business_name: "Sample Service", ...extra },
  });
  return res;
}

describe("KB-8 traffic cleanup, Facebook handoff, and referrals", () => {
  after(async () => {
    await closeLocalDb();
  });

  it("treats crawlers and preview fetchers as bots, but not Facebook or Instagram in-app browsers", () => {
    for (const ua of [
      "facebookexternalhit/1.1",
      "Facebot",
      "Slackbot-LinkExpanding 1.0",
      "Twitterbot/1.0",
      "Discordbot/2.0",
      "WhatsApp/2.23.20.0",
      "TelegramBot (like TwitterBot)",
      "LinkedInBot/1.0",
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0)",
      "Mozilla/5.0 (compatible; Applebot/0.1)",
      "curl/8.0",
      "python-requests/2.31",
      "Mozilla/5.0 HeadlessChrome/120.0.0.0",
    ]) {
      assert.equal(isBotUserAgent(ua), true, ua);
    }
    const fbIos = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E236 [FBAN/FBIOS;FBAV/450.0.0.40.109;FBBV/1;FBMD/iPhone;FBSN/iOS]";
    const fbAndroid = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0.0.40.109;]";
    const ig = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0.0.0";
    assert.equal(isSocialInAppBrowser(fbIos), true);
    assert.equal(isBotUserAgent(fbIos), false);
    assert.equal(isBotUserAgent(fbAndroid), false);
    assert.equal(isBotUserAgent(ig), false);
  });

  it("ignores QA beacons and keeps likely-bot sessions out of main traffic but listed separately", async () => {
    const qa = await send("/api/t", {
      method: "POST",
      headers: { "x-kovaquote-qa": "1", "user-agent": UA + " KovaQuoteQA" },
      json: { type: "pageview", sid: "qasessionkb800000001", vid: "qavisitorkb800000001", path: "/", sw: 390, sh: 844 },
    });
    assert.equal(qa.status, 204);

    await send("/api/t", {
      method: "POST",
      json: { type: "pageview", sid: "realsessionkb8000001", vid: "realvisitorkb8000001", pvk: "pvreal1", path: "/", sw: 390, sh: 844 },
    });
    await send("/api/t", {
      method: "POST",
      json: { type: "pageview", sid: "botsessionkb80000001", vid: "botvisitorkb80000001", pvk: "pvbot1", path: "/", sw: 800, sh: 600, wd: true },
    });
    await send("/api/t", {
      method: "POST",
      json: { type: "pageview", sid: "screensessionkb80001", vid: "screenvisitorkb80001", pvk: "pvscreen1", path: "/", sw: 800, sh: 600 },
      headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" },
    });

    const overview = await getOwnerOverview("all");
    assert.ok(overview.likelyBots.sessions >= 2, JSON.stringify(overview.likelyBots));
    assert.ok(overview.likelyBots.webdriverSessions >= 1);
    const screens = overview.audience.screens.map((s) => s.name);
    assert.equal(screens.includes("800×600"), false);
    const qaRows = await sql("SELECT session_id FROM analytics_sessions WHERE session_id = $1", ["qasessionkb800000001"]);
    assert.equal(qaRows.length, 0);
    const kept = await sql("SELECT session_id FROM analytics_sessions WHERE session_id = $1", ["botsessionkb80000001"]);
    assert.equal(kept.length, 1);
  });

  it("gives each account a referral code, backfills idempotently, and records first-touch referrals", async () => {
    const ownerRes = await signup("referrer-kb8@example.com");
    assert.equal(ownerRes.status, 303);
    const owner = (await sql("SELECT id, referral_code FROM users WHERE email = $1", ["referrer-kb8@example.com"]))[0];
    assert.match(owner.referral_code, /^[a-z0-9]{8}$/);

    await sql("UPDATE users SET referral_code = NULL WHERE id = $1", [owner.id]);
    const filled = await backfillReferralCodes();
    assert.ok(filled >= 1);
    const again = await backfillReferralCodes();
    assert.equal(again, 0);
    const restored = (await sql("SELECT referral_code FROM users WHERE id = $1", [owner.id]))[0].referral_code;
    assert.match(restored, /^[a-z0-9]{8}$/);
    assert.equal(await ensureReferralCode(owner.id), restored);

    const landing = await send("/?ref=" + restored + "&utm_source=referral");
    assert.equal(cookieFrom(landing, "kq_ref"), restored);

    const referred = await signup("referred-kb8@example.com", { ref: restored });
    assert.equal(referred.status, 303);
    const row = (await sql("SELECT referred_by FROM users WHERE email = $1", ["referred-kb8@example.com"]))[0];
    assert.equal(Number(row.referred_by), Number(owner.id));

    const invalid = await signup("invalid-ref-kb8@example.com", { ref: "zzzzzzzz" });
    assert.equal(invalid.status, 303);
    const invalidRow = (await sql("SELECT referred_by FROM users WHERE email = $1", ["invalid-ref-kb8@example.com"]))[0];
    assert.equal(invalidRow.referred_by, null);

    const self = await signup("referrer-kb8@example.com", { ref: restored });
    assert.equal(self.status, 303);
    const selfRow = (await sql("SELECT referred_by FROM users WHERE email = $1", ["referrer-kb8@example.com"]))[0];
    assert.equal(selfRow.referred_by, null);

    const overview = await getOwnerOverview("all");
    assert.equal(overview.referrals.signups, 0, "example.net accounts are test accounts and stay out of referral counts");
  });

  it("shows the referral prompt in settings and carries a generator draft cookie through signup", async () => {
    const draft = JSON.stringify({
      v: 1,
      trade: "plumbing",
      businessName: "Sample Plumbing",
      items: [{ description: "Fix leak", qty: "1", unit: "", price: "120" }],
      notIncluded: "",
      depositPercent: "",
      sample: false,
    });
    const res = await signup("draft-kb8@example.com", { generator_draft: draft });
    assert.equal(res.status, 303);
    assert.equal(cookieFrom(res, "kq_generator_draft"), draft);
    const session = cookieFrom(res, "kq_session") || cookieFrom(res, "session");
    const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    assert.ok(cookies.some((c) => c.startsWith("kq_generator_draft=")), cookies.join(" | "));
    assert.ok(session || cookies.length >= 2);

    const loginCookie = cookies.map((c) => c.split(";")[0]).filter((c) => !c.startsWith("kq_generator_draft=")).join("; ");
    const settings = await send("/settings", { cookie: loginCookie });
    assert.equal(settings.status, 200);
    const html = await settings.text();
    assert.match(html, /Know another owner who still quotes by text\? Send them KovaQuote:/);
    assert.match(html, /Copy link/);
    assert.doesNotMatch(html, /free month|reward/i);
  });

  it("does not treat Snapchat or Pinterest in-app browsers as bots, and QA still wins over FBAN", () => {
    const snap = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/12.0.0.0";
    const pin = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [Pinterest/iOS]";
    assert.equal(isBotUserAgent(snap), false);
    assert.equal(isBotUserAgent(pin), false);
    assert.equal(isBotUserAgent("Pinterestbot/1.0"), true);
    assert.equal(isBotUserAgent("Mozilla/5.0 (compatible; pinterest.com/bot.html)"), true);
    assert.equal(isBotUserAgent("Snap URL Preview"), true);
    const fbQa = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/21E236 [FBAN/FBIOS;FBAV/450.0] KovaQuoteQA";
    const igQa = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0 KovaQuoteQA";
    assert.equal(isBotUserAgent(fbQa), true);
    assert.equal(isBotUserAgent(igQa), true);
  });

  it("keeps the first-touch referral cookie when a later body or URL code differs", async () => {
    await signup("first-ref-kb8@example.com");
    await signup("second-ref-kb8@example.com");
    const first = (await sql("SELECT id, referral_code FROM users WHERE email = $1", ["first-ref-kb8@example.com"]))[0];
    const second = (await sql("SELECT referral_code FROM users WHERE email = $1", ["second-ref-kb8@example.com"]))[0];
    const res = await signup("later-ref-kb8@example.com", { ref: second.referral_code });
    assert.equal(res.status, 303);
    const before = (await sql("SELECT referred_by FROM users WHERE email = $1", ["later-ref-kb8@example.com"]))[0];
    assert.equal(Number(before.referred_by), Number((await sql("SELECT id FROM users WHERE referral_code = $1", [second.referral_code]))[0].id));

    const kept = await send("/signup", {
      method: "POST",
      cookie: "kq_ref=" + first.referral_code,
      form: {
        email: "cookie-first-kb8@example.com",
        password: "correct horse battery",
        business_name: "Sample Service",
        ref: second.referral_code,
      },
    });
    assert.equal(kept.status, 303);
    const row = (await sql("SELECT referred_by FROM users WHERE email = $1", ["cookie-first-kb8@example.com"]))[0];
    assert.equal(Number(row.referred_by), Number(first.id));
  });

  it("blocks a cross-site referral dismiss the same way as other POSTs", async () => {
    const created = await signup("dismiss-kb8@example.com");
    const cookies = typeof created.headers.getSetCookie === "function" ? created.headers.getSetCookie() : [];
    const session = cookies.map((c) => c.split(";")[0]).filter((c) => !c.startsWith("kq_generator_draft=")).join("; ");
    const blocked = await send("/settings/referral-dismiss", {
      method: "POST",
      cookie: session,
      headers: { "sec-fetch-site": "cross-site", origin: "https://evil.example" },
    });
    assert.equal(blocked.status, 403);
    const ok = await send("/settings/referral-dismiss", { method: "POST", cookie: session });
    assert.equal(ok.status, 200);
    const flag = (await sql("SELECT referral_prompt_dismissed FROM users WHERE email = $1", ["dismiss-kb8@example.com"]))[0];
    assert.equal(flag.referral_prompt_dismissed, true);
  });

  it("does not set a draft cookie when signup did not post a draft, and limits encoded cookie length", async () => {
    const res = await signup("nodraft-kb8@example.com");
    const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
    assert.equal(cookies.some((c) => c.startsWith("kq_generator_draft=")), false);
    const { generatorDraftCookie } = await import("../src/lib/referrals.js");
    const big = JSON.stringify({ v: 1, trade: "plumbing", businessName: "x".repeat(120), items: Array.from({ length: 30 }, () => ({ description: "d".repeat(200), qty: "1", unit: "", price: "1" })), notIncluded: "", depositPercent: "", sample: false });
    assert.equal(generatorDraftCookie(big, new Request("https://kovaquote.com/signup")), "");
    const small = JSON.stringify({ v: 1, trade: "plumbing", businessName: "Sample", items: [{ description: "Fix", qty: "1", unit: "", price: "10" }], notIncluded: "", depositPercent: "", sample: false });
    const cookie = generatorDraftCookie(small, new Request("https://kovaquote.com/signup"));
    assert.match(cookie, /Max-Age=86400/);
    assert.match(cookie, /Secure/);
  });

});
