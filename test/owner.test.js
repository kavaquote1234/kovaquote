import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";
process.env.OWNER_DASHBOARD_KEY = "test-owner-passcode-1234567890-abcdef";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb } from "../src/lib/db.js";
import { resetOwnerLoginRateLimits } from "../src/lib/ownerAuth.js";

function req(path, { method = "GET", headers = {}, body } = {}) {
  const h = new Headers({
    host: "kovaquote.test",
    "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36",
    ...headers,
  });
  if (method !== "GET" && method !== "HEAD" && !h.has("sec-fetch-site")) {
    h.set("sec-fetch-site", "same-origin");
  }
  return new Request(`http://kovaquote.test${path}`, { method, headers: h, body });
}

describe("Owner Analytics Dashboard & Telemetry", () => {
  before(() => {
    resetOwnerLoginRateLimits();
  });

  after(async () => {
    await closeLocalDb();
  });

  it("redirects unauthenticated /owner to /owner/login with noindex headers and returns 401 on /api/owner/*", async () => {
    const rOwner = await handleRequest(req("/owner"));
    assert.equal(rOwner.status, 303);
    assert.equal(rOwner.headers.get("location"), "/owner/login");
    assert.equal(rOwner.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
    assert.equal(rOwner.headers.get("cache-control"), "no-store");

    const rLogin = await handleRequest(req("/owner/login"));
    assert.equal(rLogin.status, 200);
    assert.equal(rLogin.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
    const loginHtml = await rLogin.text();
    assert.match(loginHtml, /name="robots" content="noindex, nofollow, noarchive"/);

    const rApi = await handleRequest(req("/api/owner/overview"));
    assert.equal(rApi.status, 401);
    assert.equal(rApi.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

    const rCsv = await handleRequest(req("/api/owner/export.csv"));
    assert.equal(rCsv.status, 401);
  });

  it("does not expose /owner in public home, robots.txt, or sitemap.xml, and includes /analytics.js on public pages", async () => {
    const rHome = await handleRequest(req("/"));
    assert.equal(rHome.status, 200);
    const homeHtml = await rHome.text();
    assert.match(homeHtml, /<script src="\/analytics\.js" defer><\/script>/);
    assert.doesNotMatch(homeHtml, /\/owner/);

    const rRobots = await handleRequest(req("/robots.txt"));
    const robotsTxt = await rRobots.text();
    assert.doesNotMatch(robotsTxt, /\/owner/);

    const rSitemap = await handleRequest(req("/sitemap.xml"));
    const sitemapXml = await rSitemap.text();
    assert.doesNotMatch(sitemapXml, /\/owner/);
  });

  it("rate-limits 5 failed owner logins per IP and allows valid login with HttpOnly SameSite=Strict cookie", async () => {
    resetOwnerLoginRateLimits();
    const ipHeader = { "x-kovaquote-client-ip": "203.0.113.55" };

    for (let i = 1; i <= 5; i++) {
      const r = await handleRequest(
        req("/owner/login", {
          method: "POST",
          headers: { ...ipHeader, "content-type": "application/x-www-form-urlencoded" },
          body: "passcode=wrong-passcode",
        }),
      );
      assert.equal(r.status, i < 5 ? 401 : 429);
    }

    const rBlocked = await handleRequest(
      req("/owner/login", {
        method: "POST",
        headers: { ...ipHeader, "content-type": "application/x-www-form-urlencoded" },
        body: `passcode=${encodeURIComponent(process.env.OWNER_DASHBOARD_KEY)}`,
      }),
    );
    assert.equal(rBlocked.status, 429);

    const rOk = await handleRequest(
      req("/owner/login", {
        method: "POST",
        headers: { "x-kovaquote-client-ip": "203.0.113.77", "content-type": "application/x-www-form-urlencoded" },
        body: `passcode=${encodeURIComponent(process.env.OWNER_DASHBOARD_KEY)}`,
      }),
    );
    assert.equal(rOk.status, 303);
    assert.equal(rOk.headers.get("location"), "/owner");
    const setCookie = rOk.headers.get("set-cookie") || "";
    assert.match(setCookie, /kq_owner_session=/);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
  });

  it("ingests telemetry beacons, filters bots, and returns full structured data in /api/owner/overview and CSV", async () => {
    const rBot = await handleRequest(
      req("/api/t", {
        method: "POST",
        headers: { "user-agent": "curl/8.5.0", "content-type": "application/json" },
        body: JSON.stringify({ type: "pageview", sid: "bot_s", vid: "bot_v", pvk: "bot_p", path: "/pricing" }),
      }),
    );
    assert.equal(rBot.status, 204);

    const rPv = await handleRequest(
      req("/api/t", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "pageview",
          sid: "sess_1",
          vid: "vis_1",
          pvk: "pv_1",
          path: "/pricing",
          title: "KovaQuote Pricing",
          ref: "https://l.facebook.com/post/123",
          utm_source: "facebook",
          utm_medium: "social",
          utm_campaign: "hourly_page",
          sw: 1440,
          sh: 900,
          lang: "en-US",
          tz: "America/Los_Angeles",
        }),
      }),
    );
    assert.equal(rPv.status, 204);

    const rLeave = await handleRequest(
      req("/api/t", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "leave", sid: "sess_1", vid: "vis_1", pvk: "pv_1", path: "/pricing", dur: 42, scroll: 85 }),
      }),
    );
    assert.equal(rLeave.status, 204);

    const rEv = await handleRequest(
      req("/api/t", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "event", sid: "sess_1", vid: "vis_1", path: "/pricing", name: "cta_signup", label: "Start free" }),
      }),
    );
    assert.equal(rEv.status, 204);

    const rLogin = await handleRequest(
      req("/owner/login", {
        method: "POST",
        headers: { "x-kovaquote-client-ip": "198.51.100.9", "content-type": "application/x-www-form-urlencoded" },
        body: `passcode=${encodeURIComponent(process.env.OWNER_DASHBOARD_KEY)}`,
      }),
    );
    const cookie = (rLogin.headers.get("set-cookie") || "").split(";")[0];

    const rDash = await handleRequest(req("/owner", { headers: { cookie } }));
    assert.equal(rDash.status, 200);
    assert.equal(rDash.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
    const dashHtml = await rDash.text();
    assert.match(dashHtml, /<script src="\/owner\.js" defer><\/script>/);

    const rOverview = await handleRequest(req("/api/owner/overview?range=7d", { headers: { cookie } }));
    assert.equal(rOverview.status, 200);
    const data = await rOverview.json();
    assert.equal(data.kpis.totalViews, 1);
    assert.equal(data.kpis.uniqueVisitors, 1);
    assert.equal(data.kpis.avgTimeOnSiteSeconds, 42);
    assert.equal(data.pages.top[0].path, "/pricing");
    assert.equal(data.pages.top[0].avgDuration, 42);
    assert.equal(data.pages.top[0].avgScroll, 85);
    assert.equal(data.acquisition.channels[0].channel, "Facebook");
    assert.equal(data.acquisition.utms[0].source, "facebook");
    assert.ok(data.activity.some((a) => a.kind === "event" && a.source === "cta_signup"));

    const rCsv = await handleRequest(req("/api/owner/export.csv?range=7d", { headers: { cookie } }));
    assert.equal(rCsv.status, 200);
    assert.match(rCsv.headers.get("content-type") || "", /text\/csv/);
    const csvText = await rCsv.text();
    assert.match(csvText, /\/pricing/);

    const rLogout = await handleRequest(req("/owner/logout", { method: "POST", headers: { cookie } }));
    assert.equal(rLogout.status, 303);
    assert.match(rLogout.headers.get("set-cookie") || "", /Max-Age=0/);
  });
});
