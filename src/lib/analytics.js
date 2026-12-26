import crypto from "node:crypto";
import { sql } from "./db.js";
import { clientIp } from "./http.js";

const BOT_UA_RE =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|facebot|headless|phantom|selenium|puppeteer|playwright|curl|wget|python-requests|python-urllib|go-http-client|okhttp|axios|node-fetch|undici|render|uptime|monitor|pingdom|datadog|statuscake|betterstack|lighthouse|pagespeed|gtmetrix|ahrefs|semrush|mj12bot|dotbot|bytespider|gptbot|claudebot|anthropic-ai|applebot|yandex|baidu|duckduckbot|sogou|exabot|ia_archiver|whatsapp|telegrambot|slackbot|discordbot|twitterbot|linkedinbot|pinterest/i;

const STATIC_EXT_RE = /\.(css|js|mjs|map|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|eot|webmanifest|xml|txt|pdf|zip)$/i;

const cache = globalThis;

export async function ensureAnalyticsTables() {
  if (cache.kovaAnalyticsReady) return cache.kovaAnalyticsReady;
  cache.kovaAnalyticsReady = (async () => {
    await sql(`CREATE TABLE IF NOT EXISTS analytics_sessions (
      session_id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      entry_path TEXT NOT NULL DEFAULT '/',
      exit_path TEXT NOT NULL DEFAULT '/',
      pageviews_count INTEGER NOT NULL DEFAULT 1,
      referrer TEXT NOT NULL DEFAULT '',
      referrer_host TEXT NOT NULL DEFAULT '',
      utm_source TEXT NOT NULL DEFAULT '',
      utm_medium TEXT NOT NULL DEFAULT '',
      utm_campaign TEXT NOT NULL DEFAULT '',
      utm_content TEXT NOT NULL DEFAULT '',
      utm_term TEXT NOT NULL DEFAULT '',
      device_type TEXT NOT NULL DEFAULT 'desktop',
      browser TEXT NOT NULL DEFAULT 'Other',
      os TEXT NOT NULL DEFAULT 'Other',
      screen_width INTEGER NOT NULL DEFAULT 0,
      screen_height INTEGER NOT NULL DEFAULT 0,
      language TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      ip_hash TEXT NOT NULL DEFAULT '',
      is_returning BOOLEAN NOT NULL DEFAULT FALSE
    )`);
    await sql(`CREATE TABLE IF NOT EXISTS analytics_pageviews (
      id SERIAL PRIMARY KEY,
      pageview_key TEXT UNIQUE,
      session_id TEXT NOT NULL,
      visitor_id TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      path TEXT NOT NULL DEFAULT '/',
      query_string TEXT NOT NULL DEFAULT '',
      page_title TEXT NOT NULL DEFAULT '',
      referrer TEXT NOT NULL DEFAULT '',
      referrer_host TEXT NOT NULL DEFAULT '',
      utm_source TEXT NOT NULL DEFAULT '',
      utm_medium TEXT NOT NULL DEFAULT '',
      utm_campaign TEXT NOT NULL DEFAULT '',
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      max_scroll_pct INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await sql(`CREATE TABLE IF NOT EXISTS analytics_events (
      id SERIAL PRIMARY KEY,
      session_id TEXT NOT NULL DEFAULT '',
      visitor_id TEXT NOT NULL DEFAULT '',
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      event_name TEXT NOT NULL,
      path TEXT NOT NULL DEFAULT '',
      label TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_sessions_started_at ON analytics_sessions(started_at DESC)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_sessions_last_seen_at ON analytics_sessions(last_seen_at DESC)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_sessions_visitor_id ON analytics_sessions(visitor_id)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_pageviews_created_at ON analytics_pageviews(created_at DESC)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_pageviews_started_at ON analytics_pageviews(started_at DESC)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_pageviews_path ON analytics_pageviews(path)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_pageviews_session_id ON analytics_pageviews(session_id)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_pageviews_visitor_id ON analytics_pageviews(visitor_id)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at ON analytics_events(created_at DESC)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_events_event_name ON analytics_events(event_name)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_events_path ON analytics_events(path)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_events_session_id ON analytics_events(session_id)");
    await sql("CREATE INDEX IF NOT EXISTS idx_analytics_events_visitor_id ON analytics_events(visitor_id)");
  })().catch((err) => {
    cache.kovaAnalyticsReady = undefined;
    throw err;
  });
  return cache.kovaAnalyticsReady;
}

export function resetAnalyticsTableCache() {
  cache.kovaAnalyticsReady = undefined;
}

export function isBotUserAgent(ua) {
  const s = String(ua || "").trim();
  if (!s || s.length < 8) return true;
  return BOT_UA_RE.test(s);
}

export function isIgnoredAnalyticsPath(pathname) {
  const p = String(pathname || "").trim().toLowerCase();
  if (!p) return true;
  if (
    p === "/health" ||
    p === "/status" ||
    p === "/robots.txt" ||
    p === "/sitemap.xml" ||
    p === "/owner" ||
    p.startsWith("/owner/") ||
    p.startsWith("/api/")
  ) {
    return true;
  }
  return STATIC_EXT_RE.test(p);
}

export function parseUserAgent(ua) {
  const s = String(ua || "");
  let device_type = "desktop";
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(s)) {
    device_type = "tablet";
  } else if (/mobile|iphone|ipod|android.*mobile|blackberry|iemobile|opera mini/i.test(s)) {
    device_type = "mobile";
  }

  let browser = "Other";
  if (/edg\//i.test(s)) browser = "Edge";
  else if (/opr\/|opera/i.test(s)) browser = "Opera";
  else if (/samsungbrowser/i.test(s)) browser = "Samsung Internet";
  else if (/firefox|fxios/i.test(s)) browser = "Firefox";
  else if (/chrome|crios/i.test(s) && !/edg\//i.test(s)) browser = "Chrome";
  else if (/safari/i.test(s) && !/chrome|crios|android/i.test(s)) browser = "Safari";

  let os = "Other";
  if (/iphone|ipad|ipod/i.test(s)) os = "iOS";
  else if (/android/i.test(s)) os = "Android";
  else if (/cros/i.test(s)) os = "ChromeOS";
  else if (/windows/i.test(s)) os = "Windows";
  else if (/mac os x|macintosh/i.test(s)) os = "macOS";
  else if (/linux/i.test(s)) os = "Linux";

  return { device_type, browser, os };
}

function cleanStr(value, maxLen = 200) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLen);
}

function cleanPath(value) {
  let p = cleanStr(value, 300);
  if (!p.startsWith("/")) p = "/" + p;
  const qIdx = p.indexOf("?");
  if (qIdx >= 0) p = p.slice(0, qIdx);
  const hIdx = p.indexOf("#");
  if (hIdx >= 0) p = p.slice(0, hIdx);
  return p || "/";
}

function cleanInt(value, min = 0, max = 86400) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function extractReferrerHost(referrer) {
  const raw = cleanStr(referrer, 500);
  if (!raw) return "";
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "kovaquote.com" || host === "localhost" || host === "127.0.0.1") return "";
    return host.slice(0, 120);
  } catch {
    return "";
  }
}

function extractCountry(request) {
  const raw =
    request.headers.get("cf-ipcountry") ||
    request.headers.get("x-vercel-ip-country") ||
    request.headers.get("x-country-code") ||
    request.headers.get("fly-client-country") ||
    request.headers.get("x-render-country") ||
    "";
  const c = cleanStr(raw, 8).toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== "XX" ? c : "";
}

function hashIp(request) {
  const ip = clientIp(request);
  if (!ip) return "";
  const salt = (process.env.OWNER_DASHBOARD_KEY || process.env.DATABASE_URL || "kovaquote-ip-salt-v1").slice(0, 32);
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

export async function ingestBeacon(request, payload, user = null) {
  const ua = request.headers.get("user-agent") || "";
  if (isBotUserAgent(ua)) return { ignored: true, reason: "bot" };
  if (!payload || typeof payload !== "object") return { ignored: true, reason: "invalid" };

  const type = cleanStr(payload.type, 24);
  const path = cleanPath(payload.path || "/");
  if (isIgnoredAnalyticsPath(path)) return { ignored: true, reason: "path" };

  const sessionId = cleanStr(payload.sid, 64);
  const visitorId = cleanStr(payload.vid, 64);
  if (!sessionId || !visitorId) return { ignored: true, reason: "ids" };

  await ensureAnalyticsTables();

  const userId = user?.id ? Number(user.id) : null;
  const pageviewKey = cleanStr(payload.pvk, 64);

  if (type === "pageview") {
    const queryString = cleanStr(payload.qs, 300);
    const pageTitle = cleanStr(payload.title, 200);
    const referrer = cleanStr(payload.ref, 500);
    const referrerHost = extractReferrerHost(referrer);
    const utmSource = cleanStr(payload.utm_source, 100).toLowerCase();
    const utmMedium = cleanStr(payload.utm_medium, 100).toLowerCase();
    const utmCampaign = cleanStr(payload.utm_campaign, 120);
    const utmContent = cleanStr(payload.utm_content, 120);
    const utmTerm = cleanStr(payload.utm_term, 120);
    const screenWidth = cleanInt(payload.sw, 0, 10000);
    const screenHeight = cleanInt(payload.sh, 0, 10000);
    const language = cleanStr(payload.lang, 32);
    const timezone = cleanStr(payload.tz, 64);
    const country = extractCountry(request);
    const ipHash = hashIp(request);
    const { device_type, browser, os } = parseUserAgent(ua);

    // Check if visitor has an earlier session (returning visitor)
    const prior = await sql(
      "SELECT 1 FROM analytics_sessions WHERE visitor_id = $1 AND session_id <> $2 LIMIT 1",
      [visitorId, sessionId],
    );
    const isReturning = prior.length > 0;

    await sql(
      `INSERT INTO analytics_sessions (
        session_id, visitor_id, user_id, started_at, last_seen_at, duration_seconds,
        entry_path, exit_path, pageviews_count, referrer, referrer_host,
        utm_source, utm_medium, utm_campaign, utm_content, utm_term,
        device_type, browser, os, screen_width, screen_height,
        language, timezone, country, ip_hash, is_returning
      ) VALUES (
        $1, $2, $3, NOW(), NOW(), 0,
        $4, $4, 1, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13, $14, $15, $16,
        $17, $18, $19, $20, $21
      )
      ON CONFLICT (session_id) DO UPDATE SET
        last_seen_at = NOW(),
        exit_path = EXCLUDED.exit_path,
        pageviews_count = analytics_sessions.pageviews_count + 1,
        user_id = COALESCE(analytics_sessions.user_id, EXCLUDED.user_id),
        duration_seconds = GREATEST(
          analytics_sessions.duration_seconds,
          EXTRACT(EPOCH FROM (NOW() - analytics_sessions.started_at))::INTEGER
        )`,
      [
        sessionId, visitorId, userId,
        path, referrer, referrerHost,
        utmSource, utmMedium, utmCampaign, utmContent, utmTerm,
        device_type, browser, os, screenWidth, screenHeight,
        language, timezone, country, ipHash, isReturning,
      ],
    );

    if (pageviewKey) {
      await sql(
        `INSERT INTO analytics_pageviews (
          pageview_key, session_id, visitor_id, user_id, path, query_string, page_title,
          referrer, referrer_host, utm_source, utm_medium, utm_campaign,
          started_at, duration_seconds, max_scroll_pct, created_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12,
          NOW(), 0, 0, NOW()
        )
        ON CONFLICT (pageview_key) DO NOTHING`,
        [
          pageviewKey, sessionId, visitorId, userId, path, queryString, pageTitle,
          referrer, referrerHost, utmSource, utmMedium, utmCampaign,
        ],
      );
    } else {
      await sql(
        `INSERT INTO analytics_pageviews (
          session_id, visitor_id, user_id, path, query_string, page_title,
          referrer, referrer_host, utm_source, utm_medium, utm_campaign,
          started_at, duration_seconds, max_scroll_pct, created_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11,
          NOW(), 0, 0, NOW()
        )`,
        [
          sessionId, visitorId, userId, path, queryString, pageTitle,
          referrer, referrerHost, utmSource, utmMedium, utmCampaign,
        ],
      );
    }
    return { ok: true };
  }

  if (type === "heartbeat" || type === "leave") {
    const dur = cleanInt(payload.dur, 0, 14400);
    const scroll = cleanInt(payload.scroll, 0, 100);
    if (pageviewKey) {
      await sql(
        `UPDATE analytics_pageviews
         SET duration_seconds = GREATEST(duration_seconds, $1),
             max_scroll_pct = GREATEST(max_scroll_pct, $2),
             user_id = COALESCE(user_id, $3)
         WHERE pageview_key = $4`,
        [dur, scroll, userId, pageviewKey],
      );
    }
    // Update session active duration as sum of its pageviews' durations (bounded to 14400s)
    await sql(
      `UPDATE analytics_sessions
       SET last_seen_at = NOW(),
           exit_path = $1,
           user_id = COALESCE(user_id, $2),
           duration_seconds = LEAST(14400, GREATEST(
             duration_seconds,
             COALESCE((SELECT SUM(duration_seconds)::INTEGER FROM analytics_pageviews WHERE session_id = $3), $4)
           ))
       WHERE session_id = $3`,
      [path, userId, sessionId, dur],
    );
    return { ok: true };
  }

  if (type === "event") {
    const eventName = cleanStr(payload.name, 64).replace(/[^a-zA-Z0-9_.-]/g, "_");
    if (!eventName) return { ignored: true, reason: "event_name" };
    const label = cleanStr(payload.label, 160);
    let metaJson = "{}";
    if (payload.meta && typeof payload.meta === "object") {
      try {
        metaJson = JSON.stringify(payload.meta).slice(0, 1000);
      } catch {
        metaJson = "{}";
      }
    }
    await sql(
      `INSERT INTO analytics_events (session_id, visitor_id, user_id, event_name, path, label, metadata_json, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [sessionId, visitorId, userId, eventName, path, label, metaJson],
    );
    await sql(
      "UPDATE analytics_sessions SET last_seen_at = NOW(), user_id = COALESCE(user_id, $1) WHERE session_id = $2",
      [userId, sessionId],
    );
    return { ok: true };
  }

  return { ignored: true, reason: "unknown_type" };
}

/**
 * Non-blocking server-side product & funnel event logger.
 * Never throws; analytics can never break app requests.
 */
export function trackServerEvent(request, { userId = null, eventName, path = "", label = "", metadata = {} }) {
  if (!eventName) return;
  try {
    if (request) {
      const ua = request.headers.get("user-agent") || "";
      if (isBotUserAgent(ua) && eventName === "estimate_public_viewed") return;
    }
    const safePath = path ? cleanPath(path) : "";
    const safeLabel = cleanStr(label, 160);
    let metaJson = "{}";
    try {
      metaJson = JSON.stringify(metadata || {}).slice(0, 1000);
    } catch {
      metaJson = "{}";
    }
    const uid = userId ? Number(userId) : null;
    ensureAnalyticsTables()
      .then(() =>
        sql(
          `INSERT INTO analytics_events (session_id, visitor_id, user_id, event_name, path, label, metadata_json, created_at)
           VALUES ('', '', $1, $2, $3, $4, $5, NOW())`,
          [uid, cleanStr(eventName, 64), safePath, safeLabel, metaJson],
        ),
      )
      .catch(() => {});
  } catch {
    // Never propagate analytics errors
  }
}
