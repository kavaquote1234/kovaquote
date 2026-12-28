import { describe, it, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";
process.env.OWNER_DASHBOARD_KEY = "test-owner-passcode-kb10";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb, sql } from "../src/lib/db.js";
import { getOwnerOverview } from "../src/lib/ownerData.js";

const BASE = "http://kovaquote.test";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1";

async function beacon(json, headers = {}) {
  const h = new Headers({ host: "kovaquote.test", "user-agent": UA, "sec-fetch-site": "same-origin", "content-type": "application/json", ...headers });
  const res = await handleRequest(new Request(BASE + "/api/t", { method: "POST", headers: h, body: JSON.stringify(json) }));
  assert.equal(res.status, 204);
}

describe("KB-10 homepage engagement", () => {
  after(async () => {
    await closeLocalDb();
  });

  it("keeps duration and fills attribution when the leave beacon arrives before the pageview", async () => {
    const sid = "kb10race00000000001";
    const vid = "kb10racevisitor0001";
    const pvk = "kb10racepvk00000001";
    await beacon({ type: "leave", sid, vid, pvk, path: "/", dur: 7, scroll: 40, ix: true });
    let rows = await sql("SELECT * FROM analytics_pageviews WHERE pageview_key = $1", [pvk]);
    assert.equal(rows.length, 1, "leave before pageview stores a stub");
    assert.equal(Number(rows[0].duration_seconds), 7);

    await beacon({
      type: "pageview", sid, vid, pvk, path: "/",
      qs: "?utm_source=facebook&utm_campaign=kb10",
      title: "KovaQuote home",
      ref: "https://l.facebook.com/",
      utm_source: "facebook", utm_medium: "page", utm_campaign: "kb10",
      sw: 390, sh: 844,
    });
    rows = await sql("SELECT * FROM analytics_pageviews WHERE pageview_key = $1", [pvk]);
    assert.equal(rows.length, 1, "later pageview does not add a second row");
    const pv = rows[0];
    assert.equal(Number(pv.duration_seconds), 7, "stored duration kept");
    assert.equal(Number(pv.max_scroll_pct), 40, "stored scroll kept");
    assert.equal(pv.query_string, "?utm_source=facebook&utm_campaign=kb10");
    assert.equal(pv.page_title, "KovaQuote home");
    assert.equal(pv.referrer, "https://l.facebook.com/");
    assert.equal(pv.referrer_host, "l.facebook.com");
    assert.equal(pv.utm_source, "facebook");
    assert.equal(pv.utm_medium, "page");
    assert.equal(pv.utm_campaign, "kb10");

    const sessions = await sql("SELECT pageviews_count FROM analytics_sessions WHERE session_id = $1", [sid]);
    assert.equal(sessions.length, 1);
    assert.equal(Number(sessions[0].pageviews_count), 1, "session counts the pageview once");

    // A normal in-order visit still records duration, and a repeat pageview beacon does not add a row.
    const sid2 = "kb10order0000000001";
    await beacon({ type: "pageview", sid: sid2, vid: "kb10ordervisitor001", pvk: "kb10orderpvk0000001", path: "/", sw: 390, sh: 844 });
    await beacon({ type: "pageview", sid: sid2, vid: "kb10ordervisitor001", pvk: "kb10orderpvk0000001", path: "/", sw: 390, sh: 844 });
    await beacon({ type: "leave", sid: sid2, vid: "kb10ordervisitor001", pvk: "kb10orderpvk0000001", path: "/", dur: 12, scroll: 55 });
    const ordered = await sql("SELECT duration_seconds, max_scroll_pct FROM analytics_pageviews WHERE pageview_key = $1", ["kb10orderpvk0000001"]);
    assert.equal(ordered.length, 1);
    assert.equal(Number(ordered[0].duration_seconds), 12);
    assert.equal(Number(ordered[0].max_scroll_pct), 55);
  });

  it("returns homepageVisits with per-visit fields and dashboard-matching flags", async () => {
    await beacon(
      { type: "pageview", sid: "kb10botsession00001", vid: "kb10botvisitor00001", pvk: "kb10botpvk00000001", path: "/", sw: 800, sh: 600 },
      { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" },
    );

    const overview = await getOwnerOverview("all");
    const hv = overview.homepageVisits;
    assert.ok(hv && hv.summary && Array.isArray(hv.visits));
    for (const key of ["visits", "countedVisits", "likelyBotVisits", "internalAccountVisits", "avgDurationSeconds", "zeroDurationVisits"]) {
      assert.equal(typeof hv.summary[key], "number", key);
    }
    assert.ok(hv.visits.length >= 3);
    for (const v of hv.visits) {
      for (const key of ["landedAt", "source", "utmCampaign", "device", "browser", "os", "screen", "country"]) {
        assert.equal(typeof v[key], "string", key);
      }
      for (const key of ["durationSeconds", "scrollPct"]) assert.equal(typeof v[key], "number", key);
      for (const key of ["interacted", "likelyBot", "internalAccount"]) assert.equal(typeof v[key], "boolean", key);
      assert.ok(!Number.isNaN(Date.parse(v.landedAt)));
      assert.equal("ip" in v || "ipHash" in v || "email" in v || "visitorId" in v, false);
    }

    const race = hv.visits.find((v) => v.utmCampaign === "kb10");
    assert.ok(race, "race visit keeps its campaign");
    assert.equal(race.source, "facebook");
    assert.equal(race.durationSeconds, 7);
    assert.equal(race.scrollPct, 40);
    assert.equal(race.device, "mobile");
    assert.equal(race.screen, "390x844");

    assert.ok(hv.visits.some((v) => v.likelyBot), "likely-bot homepage visit is flagged");
    assert.equal(hv.summary.visits, hv.visits.length);
    assert.equal(
      hv.summary.countedVisits,
      hv.visits.filter((v) => !v.likelyBot && !v.internalAccount).length,
    );

    // Counted homepage visits match the homepage row in the main top-pages table.
    const home = overview.pages.top.find((p) => p.path === "/");
    assert.ok(home);
    assert.equal(hv.summary.countedVisits, home.views);
  });
});
