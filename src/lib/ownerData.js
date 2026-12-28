import Stripe from "stripe";
import { sql } from "./db.js";
import { ensureAnalyticsTables } from "./analytics.js";
import { FREE_ESTIMATE_LIMIT, PLAN_MONTHLY_CENTS, PLAN_YEARLY_CENTS } from "./config.js";
import { csvCell } from "./security.js";

const STRIPE_API_VERSION = "2026-12-16.endive";
const STRIPE_CACHE_TTL_MS = 60_000;

const stripeCache = {
  fetchedAt: 0,
  data: null,
  inflight: null,
};

export function normalizeRange(raw) {
  const r = String(raw || "7d").trim().toLowerCase();
  if (r === "today" || r === "24h" || r === "7d" || r === "30d" || r === "all") return r;
  return "7d";
}

function startOfTodayPT() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  // Compute UTC timestamp corresponding to 00:00 America/Los_Angeles
  const probe = new Date(`${parts.year}-${parts.month}-${parts.day}T08:00:00Z`);
  const tzHour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "2-digit",
      hour12: false,
    }).format(probe),
  );
  const offsetHours = tzHour === 0 ? 8 : 7;
  return new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), offsetHours, 0, 0));
}

export function rangeSince(range) {
  const now = Date.now();
  if (range === "today") return startOfTodayPT().toISOString();
  if (range === "24h") return new Date(now - 24 * 3600_000).toISOString();
  if (range === "7d") return new Date(now - 7 * 86400_000).toISOString();
  if (range === "30d") return new Date(now - 30 * 86400_000).toISOString();
  return "1970-01-01T00:00:00.000Z";
}

function classifyChannel(utmSource, referrerHost) {
  const src = String(utmSource || "").toLowerCase();
  const host = String(referrerHost || "").toLowerCase();
  const hay = `${src} ${host}`;
  if (!src && !host) return "Direct";
  if (/facebook|fb\.com|fb\.me|\bfb\b/.test(hay)) return "Facebook";
  if (/bluesky|bsky\.app/.test(hay)) return "Bluesky";
  if (/mastodon|mstdn|fosstodon/.test(hay)) return "Mastodon";
  if (/tumblr|t\.umblr/.test(hay)) return "Tumblr";
  if (/google\.|\bgoogle\b/.test(hay)) return "Google";
  if (/reddit/.test(hay)) return "Reddit";
  return "Other";
}

async function fetchStripeSummary() {
  const key = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!key || process.env.NODE_ENV === "test") {
    return {
      configured: false,
      error: null,
      activeSubscriptions: 0,
      monthlyCount: 0,
      yearlyCount: 0,
      mrrCents: 0,
      arrCents: 0,
      checkoutsStarted: 0,
      checkoutsCompleted: 0,
      abandonmentPct: 0,
      totalRevenueCents: 0,
      recentCheckouts: [],
      recentSubscriptions: [],
    };
  }
  const now = Date.now();
  if (stripeCache.data && now - stripeCache.fetchedAt < STRIPE_CACHE_TTL_MS) {
    return stripeCache.data;
  }
  if (stripeCache.inflight) return stripeCache.inflight;

  stripeCache.inflight = (async () => {
    try {
      const stripe = new Stripe(key, { apiVersion: STRIPE_API_VERSION, timeout: 8000 });
      const [subsRes, checkoutsRes, invoicesRes] = await Promise.all([
        stripe.subscriptions.list({ status: "active", limit: 100 }),
        stripe.checkout.sessions.list({ limit: 50 }),
        stripe.invoices.list({ status: "paid", limit: 100 }),
      ]);

      let monthlyCount = 0;
      let yearlyCount = 0;
      let mrrCents = 0;
      const recentSubscriptions = [];

      for (const sub of subsRes.data || []) {
        const item = sub.items?.data?.[0];
        const price = item?.price;
        const unit = Number(price?.unit_amount || 0);
        const qty = Number(item?.quantity || 1);
        const interval = price?.recurring?.interval || "month";
        if (interval === "year") {
          yearlyCount += 1;
          mrrCents += Math.round((unit * qty) / 12);
        } else {
          monthlyCount += 1;
          mrrCents += unit * qty;
        }
        recentSubscriptions.push({
          id: sub.id,
          status: sub.status,
          plan: interval === "year" ? "yearly" : "monthly",
          amountCents: unit * qty,
          interval,
          createdAt: sub.created ? new Date(sub.created * 1000).toISOString() : null,
          currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
        });
      }

      const checkouts = checkoutsRes.data || [];
      const checkoutsStarted = checkouts.length;
      const checkoutsCompleted = checkouts.filter((c) => c.status === "complete").length;
      const abandonmentPct =
        checkoutsStarted > 0 ? Math.round(((checkoutsStarted - checkoutsCompleted) / checkoutsStarted) * 100) : 0;

      const recentCheckouts = checkouts.slice(0, 15).map((c) => ({
        id: c.id,
        status: c.status || "open",
        paymentStatus: c.payment_status || "",
        amountTotalCents: Number(c.amount_total || 0),
        customerEmail: c.customer_details?.email || c.customer_email || "",
        createdAt: c.created ? new Date(c.created * 1000).toISOString() : null,
      }));

      let totalRevenueCents = 0;
      for (const inv of invoicesRes.data || []) {
        totalRevenueCents += Number(inv.amount_paid || 0);
      }

      const data = {
        configured: true,
        error: null,
        activeSubscriptions: (subsRes.data || []).length,
        monthlyCount,
        yearlyCount,
        mrrCents,
        arrCents: mrrCents * 12,
        checkoutsStarted,
        checkoutsCompleted,
        abandonmentPct,
        totalRevenueCents,
        recentCheckouts,
        recentSubscriptions: recentSubscriptions.slice(0, 15),
      };
      stripeCache.data = data;
      stripeCache.fetchedAt = Date.now();
      return data;
    } catch (err) {
      return {
        configured: true,
        error: err?.message ? String(err.message).slice(0, 120) : "Stripe fetch failed",
        activeSubscriptions: 0,
        monthlyCount: 0,
        yearlyCount: 0,
        mrrCents: 0,
        arrCents: 0,
        checkoutsStarted: 0,
        checkoutsCompleted: 0,
        abandonmentPct: 0,
        totalRevenueCents: 0,
        recentCheckouts: [],
        recentSubscriptions: [],
      };
    } finally {
      stripeCache.inflight = null;
    }
  })();

  return stripeCache.inflight;
}

export async function getOwnerOverview(rawRange = "7d") {
  const range = normalizeRange(rawRange);
  const since = rangeSince(range);
  const bucketUnit = range === "today" || range === "24h" ? "hour" : "day";
  const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();

  await ensureAnalyticsTables();

  const [
    liveRes,
    pvSummaryRes,
    sessSummaryRes,
    trendPvRes,
    trendSignupRes,
    sourcesRawRes,
    topRefRes,
    utmRes,
    topPagesRes,
    landingPagesRes,
    exitPagesRes,
    devicesRes,
    browsersRes,
    osRes,
    screensRes,
    countriesRes,
    timezonesRes,
    usersTotalsRes,
    signupsInRangeRes,
    estTotalsRes,
    estByStatusRes,
    estByChannelRes,
    freeEstRes,
    freeTierBucketsRes,
    invTotalsRes,
    savedItemsRes,
    demoReqRes,
    funnelRes,
    usersListRes,
    recentPvRes,
    recentEvRes,
    stripeSummary,
  ] = await Promise.all([
    sql(
      "SELECT COUNT(DISTINCT visitor_id)::INTEGER AS live_visitors FROM analytics_sessions WHERE last_seen_at >= NOW() - INTERVAL '5 minutes'",
    ),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS total_views,
         COUNT(DISTINCT visitor_id)::INTEGER AS unique_visitors,
         COUNT(DISTINCT session_id)::INTEGER AS total_sessions,
         COALESCE(ROUND(AVG(duration_seconds)), 0)::INTEGER AS avg_page_duration,
         COALESCE(ROUND(AVG(max_scroll_pct)), 0)::INTEGER AS avg_scroll_pct
       FROM analytics_pageviews
       WHERE created_at >= $1::timestamptz`,
      [since],
    ),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS sessions,
         COUNT(DISTINCT visitor_id)::INTEGER AS unique_visitors,
         COALESCE(ROUND(AVG(duration_seconds)), 0)::INTEGER AS avg_session_duration,
         COALESCE(ROUND(AVG(pageviews_count)::numeric, 2), 0)::FLOAT AS pages_per_session,
         COUNT(*) FILTER (WHERE pageviews_count <= 1)::INTEGER AS single_page_sessions,
         COUNT(*) FILTER (WHERE is_returning = TRUE)::INTEGER AS returning_sessions,
         COUNT(*) FILTER (WHERE is_returning = FALSE)::INTEGER AS new_sessions
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz`,
      [since],
    ),
    sql(
      `SELECT
         DATE_TRUNC('${bucketUnit}', created_at) AS bucket,
         COUNT(*)::INTEGER AS views,
         COUNT(DISTINCT visitor_id)::INTEGER AS visitors
       FROM analytics_pageviews
       WHERE created_at >= $1::timestamptz
       GROUP BY 1
       ORDER BY 1 ASC`,
      [since],
    ),
    sql(
      `SELECT
         DATE_TRUNC('${bucketUnit}', created_at) AS bucket,
         COUNT(*)::INTEGER AS signups
       FROM users
       WHERE created_at >= $1::timestamptz AND lower(email) NOT LIKE '%@example.invalid' AND lower(email) NOT LIKE '%.invalid'
       GROUP BY 1
       ORDER BY 1 ASC`,
      [since],
    ),
    sql(
      `SELECT utm_source, referrer_host, COUNT(*)::INTEGER AS sessions, COUNT(DISTINCT visitor_id)::INTEGER AS visitors
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz
       GROUP BY utm_source, referrer_host`,
      [since],
    ),
    sql(
      `SELECT referrer_host AS domain, COUNT(*)::INTEGER AS sessions, COUNT(DISTINCT visitor_id)::INTEGER AS visitors
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND referrer_host <> ''
       GROUP BY referrer_host
       ORDER BY sessions DESC
       LIMIT 15`,
      [since],
    ),
    sql(
      `SELECT
         utm_source, utm_medium, utm_campaign,
         COUNT(*)::INTEGER AS sessions,
         COUNT(DISTINCT visitor_id)::INTEGER AS visitors
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz
         AND (utm_source <> '' OR utm_medium <> '' OR utm_campaign <> '')
       GROUP BY utm_source, utm_medium, utm_campaign
       ORDER BY sessions DESC
       LIMIT 20`,
      [since],
    ),
    sql(
      `SELECT
         path,
         COUNT(*)::INTEGER AS views,
         COUNT(DISTINCT visitor_id)::INTEGER AS visitors,
         COALESCE(ROUND(AVG(duration_seconds)), 0)::INTEGER AS avg_duration,
         COALESCE(ROUND(AVG(max_scroll_pct)), 0)::INTEGER AS avg_scroll
       FROM analytics_pageviews
       WHERE created_at >= $1::timestamptz
       GROUP BY path
       ORDER BY views DESC
       LIMIT 25`,
      [since],
    ),
    sql(
      `SELECT entry_path AS path, COUNT(*)::INTEGER AS entries
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz
       GROUP BY entry_path
       ORDER BY entries DESC
       LIMIT 15`,
      [since],
    ),
    sql(
      `SELECT exit_path AS path, COUNT(*)::INTEGER AS exits
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz
       GROUP BY exit_path
       ORDER BY exits DESC
       LIMIT 15`,
      [since],
    ),
    sql(
      `SELECT device_type AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz
       GROUP BY device_type ORDER BY count DESC`,
      [since],
    ),
    sql(
      `SELECT browser AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz
       GROUP BY browser ORDER BY count DESC LIMIT 10`,
      [since],
    ),
    sql(
      `SELECT os AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz
       GROUP BY os ORDER BY count DESC LIMIT 10`,
      [since],
    ),
    sql(
      `SELECT (screen_width::text || '×' || screen_height::text) AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND screen_width > 0 AND screen_height > 0
       GROUP BY screen_width, screen_height ORDER BY count DESC LIMIT 10`,
      [since],
    ),
    sql(
      `SELECT CASE WHEN country = '' THEN 'Unknown' ELSE country END AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz
       GROUP BY 1 ORDER BY count DESC LIMIT 12`,
      [since],
    ),
    sql(
      `SELECT CASE WHEN timezone = '' THEN 'Unknown' ELSE timezone END AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz
       GROUP BY 1 ORDER BY count DESC LIMIT 12`,
      [since],
    ),
    sql(
      `SELECT
         COUNT(*) FILTER (WHERE lower(email) NOT LIKE '%@example.invalid' AND lower(email) NOT LIKE '%.invalid')::INTEGER AS total_users,
         COUNT(*) FILTER (WHERE lower(email) LIKE '%@example.invalid' OR lower(email) LIKE '%.invalid')::INTEGER AS test_users,
         COUNT(*) FILTER (WHERE plan = 'free')::INTEGER AS free_users,
         COUNT(*) FILTER (WHERE plan = 'monthly')::INTEGER AS monthly_users,
         COUNT(*) FILTER (WHERE plan = 'yearly')::INTEGER AS yearly_users
       FROM users`,
    ),
    sql("SELECT COUNT(*)::INTEGER AS count FROM users WHERE created_at >= $1::timestamptz AND lower(email) NOT LIKE '%@example.invalid' AND lower(email) NOT LIKE '%.invalid'", [since]),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS total_estimates,
         COALESCE(SUM(total_cents), 0)::BIGINT AS total_quoted_cents,
         COALESCE(SUM(total_cents) FILTER (WHERE status IN ('accepted', 'invoiced') OR approved_at IS NOT NULL), 0)::BIGINT AS total_approved_cents,
         COUNT(*) FILTER (WHERE created_at >= $1::timestamptz)::INTEGER AS estimates_in_range
       FROM estimates`,
      [since],
    ),
    sql("SELECT status, COUNT(*)::INTEGER AS count, COALESCE(SUM(total_cents), 0)::BIGINT AS total_cents FROM estimates GROUP BY status ORDER BY count DESC"),
    sql(
      `SELECT
         CASE
           WHEN sent_via = 'sms' THEN 'Text'
           WHEN sent_via = 'email' THEN 'Email'
           WHEN sent_via = 'both' THEN 'Both'
           ELSE 'Link / Unspecified'
         END AS channel,
         COUNT(*)::INTEGER AS count
       FROM estimates
       WHERE sent_at IS NOT NULL
       GROUP BY 1
       ORDER BY count DESC`,
    ),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS total_free_estimates,
         COUNT(*) FILTER (WHERE e.created_at >= $1::timestamptz)::INTEGER AS month_free_estimates
       FROM estimates e
       JOIN users u ON u.id = e.owner_id
       WHERE u.plan = 'free'`,
      [monthStart],
    ),
    sql(
      `WITH per_user AS (
         SELECT u.id, COUNT(e.id) FILTER (WHERE e.created_at >= $1::timestamptz)::INTEGER AS used
         FROM users u
         LEFT JOIN estimates e ON e.owner_id = u.id
         WHERE u.plan = 'free'
         GROUP BY u.id
       )
       SELECT
         COUNT(*) FILTER (WHERE used = 0)::INTEGER AS used_0,
         COUNT(*) FILTER (WHERE used BETWEEN 1 AND 2)::INTEGER AS used_1_2,
         COUNT(*) FILTER (WHERE used BETWEEN 3 AND 4)::INTEGER AS used_3_4,
         COUNT(*) FILTER (WHERE used >= $2)::INTEGER AS used_limit
       FROM per_user`,
      [monthStart, FREE_ESTIMATE_LIMIT],
    ),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS total_invoices,
         COUNT(*) FILTER (WHERE status = 'paid')::INTEGER AS paid_invoices,
         COUNT(*) FILTER (WHERE status = 'unpaid')::INTEGER AS unpaid_invoices,
         COALESCE(SUM(total_cents) FILTER (WHERE status = 'paid'), 0)::BIGINT AS paid_cents,
         COALESCE(SUM(total_cents) FILTER (WHERE status = 'unpaid'), 0)::BIGINT AS unpaid_cents,
         COUNT(*) FILTER (WHERE reminded_at IS NOT NULL)::INTEGER AS reminders_sent
       FROM invoices`,
    ),
    sql("SELECT COUNT(*)::INTEGER AS count FROM saved_items"),
    sql("SELECT COUNT(*)::INTEGER AS count FROM demo_requests"),
    sql(
      `SELECT
         (SELECT COUNT(DISTINCT visitor_id)::INTEGER FROM analytics_pageviews WHERE created_at >= $1::timestamptz) AS visitors,
         (SELECT COUNT(*)::INTEGER FROM users WHERE created_at >= $1::timestamptz AND lower(email) NOT LIKE '%@example.invalid' AND lower(email) NOT LIKE '%.invalid') AS signups,
         (SELECT COUNT(DISTINCT owner_id)::INTEGER FROM estimates WHERE created_at >= $1::timestamptz) AS created_estimate,
         (SELECT COUNT(DISTINCT owner_id)::INTEGER FROM estimates WHERE sent_at IS NOT NULL AND sent_at >= $1::timestamptz) AS sent_estimate,
         (SELECT COUNT(*)::INTEGER FROM analytics_events WHERE created_at >= $1::timestamptz AND event_name IN ('free_limit_hit', 'cta_upgrade')) AS hit_limit_or_upgrade,
         (SELECT COUNT(*)::INTEGER FROM analytics_events WHERE created_at >= $1::timestamptz AND event_name = 'checkout_started') AS checkout_started,
         (SELECT COUNT(*)::INTEGER FROM users WHERE plan IN ('monthly', 'yearly')) AS paid_subscribers`,
      [since],
    ),
    sql(
      `SELECT
         u.id,
         u.business_name,
         u.email,
         u.plan,
         u.utm_source,
         u.referrer_host,
         u.created_at,
         COUNT(DISTINCT e.id) FILTER (WHERE e.created_at >= $1::timestamptz)::INTEGER AS estimates_this_month,
         COUNT(DISTINCT e.id)::INTEGER AS estimates_total,
         COUNT(DISTINCT i.id)::INTEGER AS invoices_total,
         GREATEST(
           u.created_at,
           COALESCE(MAX(e.updated_at), u.created_at),
           COALESCE(MAX(i.updated_at), u.created_at),
           COALESCE((SELECT MAX(s.last_seen_at) FROM analytics_sessions s WHERE s.user_id = u.id), u.created_at)
         ) AS last_active
       FROM users u
       LEFT JOIN estimates e ON e.owner_id = u.id
       LEFT JOIN invoices i ON i.owner_id = u.id
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT 50`,
      [monthStart],
    ),
    sql(
      `SELECT
         'pageview' AS kind,
         path,
         COALESCE(NULLIF(utm_source, ''), NULLIF(referrer_host, ''), 'Direct') AS source,
         duration_seconds,
         max_scroll_pct,
         '' AS label,
         created_at
       FROM analytics_pageviews
       ORDER BY created_at DESC
       LIMIT 40`,
    ),
    sql(
      `SELECT
         'event' AS kind,
         path,
         event_name AS source,
         0 AS duration_seconds,
         0 AS max_scroll_pct,
         label,
         created_at
       FROM analytics_events
       ORDER BY created_at DESC
       LIMIT 40`,
    ),
    fetchStripeSummary(),
  ]);

  const pv = pvSummaryRes[0] || {};
  const sess = sessSummaryRes[0] || {};
  const ut = usersTotalsRes[0] || {};
  const est = estTotalsRes[0] || {};
  const freeEst = freeEstRes[0] || {};
  const freeBuckets = freeTierBucketsRes[0] || {};
  const inv = invTotalsRes[0] || {};
  const fn = funnelRes[0] || {};

  // DB-derived MRR/ARR fallback when Stripe isn't configured or has 0 cached
  const dbMonthly = Number(ut.monthly_users || 0);
  const dbYearly = Number(ut.yearly_users || 0);
  const dbPaid = dbMonthly + dbYearly;
  const dbMrrCents = dbMonthly * PLAN_MONTHLY_CENTS + Math.round((dbYearly * PLAN_YEARLY_CENTS) / 12);

  const activePaid = stripeSummary.configured && !stripeSummary.error
    ? Math.max(stripeSummary.activeSubscriptions, dbPaid)
    : dbPaid;
  const mrrCents = stripeSummary.configured && !stripeSummary.error && stripeSummary.mrrCents > 0
    ? stripeSummary.mrrCents
    : dbMrrCents;
  const arrCents = mrrCents * 12;

  // Merge entry & exit counts onto topPages
  const entryMap = new Map(landingPagesRes.map((r) => [r.path, Number(r.entries || 0)]));
  const exitMap = new Map(exitPagesRes.map((r) => [r.path, Number(r.exits || 0)]));
  const topPages = topPagesRes.map((r) => ({
    path: r.path,
    views: Number(r.views || 0),
    visitors: Number(r.visitors || 0),
    avgDuration: Number(r.avg_duration || 0),
    avgScroll: Number(r.avg_scroll || 0),
    entries: entryMap.get(r.path) || 0,
    exits: exitMap.get(r.path) || 0,
  }));

  // Aggregate channels
  const channelMap = new Map();
  for (const row of sourcesRawRes) {
    const ch = classifyChannel(row.utm_source, row.referrer_host);
    const cur = channelMap.get(ch) || { channel: ch, sessions: 0, visitors: 0 };
    cur.sessions += Number(row.sessions || 0);
    cur.visitors += Number(row.visitors || 0);
    channelMap.set(ch, cur);
  }
  const channels = Array.from(channelMap.values()).sort((a, b) => b.sessions - a.sessions);

  // Merge traffic trend buckets (views, visitors, signups)
  const trendMap = new Map();
  for (const r of trendPvRes) {
    const key = new Date(r.bucket).toISOString();
    trendMap.set(key, {
      bucket: key,
      views: Number(r.views || 0),
      visitors: Number(r.visitors || 0),
      signups: 0,
    });
  }
  for (const r of trendSignupRes) {
    const key = new Date(r.bucket).toISOString();
    const cur = trendMap.get(key) || { bucket: key, views: 0, visitors: 0, signups: 0 };
    cur.signups = Number(r.signups || 0);
    trendMap.set(key, cur);
  }
  const trend = Array.from(trendMap.values()).sort((a, b) => a.bucket.localeCompare(b.bucket));

  // Build funnel with step-to-step conversion rates
  const funnelSteps = [
    { key: "visitors", label: "Visitors", count: Number(fn.visitors || 0) },
    { key: "signups", label: "Signups", count: Number(fn.signups || 0) },
    { key: "created_estimate", label: "Created Estimate", count: Number(fn.created_estimate || 0) },
    { key: "sent_estimate", label: "Sent Estimate", count: Number(fn.sent_estimate || 0) },
    { key: "hit_limit", label: "Hit Limit / Upgrade Click", count: Number(fn.hit_limit_or_upgrade || 0) + Number(freeBuckets.used_limit || 0) },
    { key: "checkout_started", label: "Started Checkout", count: Math.max(Number(fn.checkout_started || 0), stripeSummary.checkoutsStarted || 0) },
    { key: "paid", label: "Paid Subscriber", count: activePaid },
  ].map((step, idx, arr) => {
    const prev = idx > 0 ? arr[idx - 1].count : 0;
    const rate = idx === 0 ? 100 : prev > 0 ? Math.min(100, Math.round((step.count / prev) * 100)) : 0;
    return { ...step, rate };
  });

  // Merge live activity stream (most recent 50)
  const activity = [...recentPvRes, ...recentEvRes]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 50)
    .map((item) => ({
      kind: item.kind,
      path: item.path || "/",
      source: item.source || "",
      label: item.label || "",
      durationSeconds: Number(item.duration_seconds || 0),
      maxScrollPct: Number(item.max_scroll_pct || 0),
      createdAt: new Date(item.created_at).toISOString(),
    }));

  const totalSessions = Number(sess.sessions || 0);
  const bounceRate = totalSessions > 0 ? Math.round((Number(sess.single_page_sessions || 0) / totalSessions) * 100) : 0;

  return {
    range,
    bucketUnit,
    generatedAt: new Date().toISOString(),
    kpis: {
      liveVisitors: Number(liveRes[0]?.live_visitors || 0),
      totalViews: Number(pv.total_views || 0),
      uniqueVisitors: Math.max(Number(pv.unique_visitors || 0), Number(sess.unique_visitors || 0)),
      avgTimeOnSiteSeconds: Number(sess.avg_session_duration || pv.avg_page_duration || 0),
      totalSignups: Number(ut.total_users || 0),
      testSignups: Number(ut.test_users || 0),
      signupsInRange: Number(signupsInRangeRes[0]?.count || 0),
      activePaidSubscribers: activePaid,
      mrrCents,
      arrCents,
      freeEstimatesThisMonth: Number(freeEst.month_free_estimates || 0),
      freeEstimatesTotal: Number(freeEst.total_free_estimates || 0),
    },
    engagement: {
      totalSessions,
      bounceRate,
      pagesPerSession: Number(sess.pages_per_session || 0),
      avgPageDurationSeconds: Number(pv.avg_page_duration || 0),
      avgScrollPct: Number(pv.avg_scroll_pct || 0),
      newSessions: Number(sess.new_sessions || 0),
      returningSessions: Number(sess.returning_sessions || 0),
    },
    trend,
    funnel: funnelSteps,
    acquisition: {
      channels,
      topReferrers: topRefRes.map((r) => ({ domain: r.domain, sessions: Number(r.sessions), visitors: Number(r.visitors) })),
      utms: utmRes.map((r) => ({
        source: r.utm_source || "(none)",
        medium: r.utm_medium || "(none)",
        campaign: r.utm_campaign || "(none)",
        sessions: Number(r.sessions),
        visitors: Number(r.visitors),
      })),
    },
    pages: {
      top: topPages,
      landing: landingPagesRes.map((r) => ({ path: r.path, entries: Number(r.entries) })),
      exit: exitPagesRes.map((r) => ({ path: r.path, exits: Number(r.exits) })),
    },
    revenue: {
      dbMonthlyUsers: dbMonthly,
      dbYearlyUsers: dbYearly,
      dbFreeUsers: Number(ut.free_users || 0),
      mrrCents,
      arrCents,
      stripe: stripeSummary,
    },
    product: {
      freeEstimatesThisMonth: Number(freeEst.month_free_estimates || 0),
      freeEstimatesTotal: Number(freeEst.total_free_estimates || 0),
      freeTierBuckets: {
        zero: Number(freeBuckets.used_0 || 0),
        oneToTwo: Number(freeBuckets.used_1_2 || 0),
        threeToFour: Number(freeBuckets.used_3_4 || 0),
        limitHit: Number(freeBuckets.used_limit || 0),
      },
      totalEstimates: Number(est.total_estimates || 0),
      estimatesInRange: Number(est.estimates_in_range || 0),
      totalQuotedCents: Number(est.total_quoted_cents || 0),
      totalApprovedCents: Number(est.total_approved_cents || 0),
      estimatesByStatus: estByStatusRes.map((r) => ({
        status: r.status,
        count: Number(r.count),
        totalCents: Number(r.total_cents || 0),
      })),
      sendChannels: estByChannelRes.map((r) => ({ channel: r.channel, count: Number(r.count) })),
      invoices: {
        total: Number(inv.total_invoices || 0),
        paid: Number(inv.paid_invoices || 0),
        unpaid: Number(inv.unpaid_invoices || 0),
        paidCents: Number(inv.paid_cents || 0),
        unpaidCents: Number(inv.unpaid_cents || 0),
        remindersSent: Number(inv.reminders_sent || 0),
      },
      savedPricesCount: Number(savedItemsRes[0]?.count || 0),
      demoRequestsCount: Number(demoReqRes[0]?.count || 0),
    },
    users: usersListRes.map((u) => ({
      id: u.id,
      businessName: u.business_name,
      email: u.email,
      isTest: /@example\.invalid$/i.test(String(u.email || "")) || /\.invalid$/i.test(String(u.email || "")),
      plan: u.plan,
      utmSource: u.utm_source || "",
      referrerHost: u.referrer_host || "",
      estimatesThisMonth: Number(u.estimates_this_month || 0),
      estimatesTotal: Number(u.estimates_total || 0),
      invoicesTotal: Number(u.invoices_total || 0),
      lastActive: u.last_active ? new Date(u.last_active).toISOString() : null,
      createdAt: u.created_at ? new Date(u.created_at).toISOString() : null,
    })),
    audience: {
      devices: devicesRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      browsers: browsersRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      os: osRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      screens: screensRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      countries: countriesRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      timezones: timezonesRes.map((r) => ({ name: r.name, count: Number(r.count) })),
    },
    activity,
  };
}

export function buildOwnerCsv(data) {
  const rows = [];
  const push = (...cols) => rows.push(cols.map(csvCell).join(","));

  push("SECTION", "METRIC / PATH / USER", "VALUE 1", "VALUE 2", "VALUE 3", "VALUE 4");
  push("KPI", "Range", data.range, "Generated At", data.generatedAt, "");
  push("KPI", "Live Visitors (5m)", data.kpis.liveVisitors, "", "", "");
  push("KPI", "Total Views", data.kpis.totalViews, "Unique Visitors", data.kpis.uniqueVisitors, "");
  push("KPI", "Avg Time on Site (s)", data.kpis.avgTimeOnSiteSeconds, "Bounce Rate (%)", data.engagement.bounceRate, "");
  push("KPI", "Total Signups", data.kpis.totalSignups, "Signups in Range", data.kpis.signupsInRange, "");
  push("KPI", "Active Paid Subscribers", data.kpis.activePaidSubscribers, "MRR ($)", (data.kpis.mrrCents / 100).toFixed(2), "ARR ($): " + (data.kpis.arrCents / 100).toFixed(2));
  push("KPI", "Free Estimates (This Month)", data.kpis.freeEstimatesThisMonth, "Free Estimates (Total)", data.kpis.freeEstimatesTotal, "");
  push("", "", "", "", "", "");

  push("TOP PAGES", "Path", "Views", "Unique Visitors", "Avg Duration (s)", "Avg Scroll (%)");
  for (const p of data.pages.top) {
    push("PAGE", p.path, p.views, p.visitors, p.avgDuration, p.avgScroll);
  }
  push("", "", "", "", "", "");

  push("CHANNELS", "Channel", "Sessions", "Unique Visitors", "", "");
  for (const c of data.acquisition.channels) {
    push("CHANNEL", c.channel, c.sessions, c.visitors, "", "");
  }
  push("", "", "", "", "", "");

  push("USERS", "Business Name", "Email", "Plan", "Estimates (Mo / Total)", "Signed Up");
  for (const u of data.users) {
    push("USER", u.businessName, u.email, u.plan, `${u.estimatesThisMonth} / ${u.estimatesTotal}`, u.createdAt || "");
  }

  return rows.join("\r\n") + "\r\n";
}
