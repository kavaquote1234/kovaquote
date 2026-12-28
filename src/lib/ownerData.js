import Stripe from "stripe";
import { sql } from "./db.js";
import { ensureAnalyticsTables } from "./analytics.js";
import { FREE_ESTIMATE_LIMIT, PLAN_MONTHLY_CENTS, PLAN_YEARLY_CENTS } from "./config.js";
import { csvCell } from "./security.js";
import {
  classifyOriginalSource,
  excludedUserWhereSql,
  isTestEmail,
  realUserWhereSql,
} from "./accountFilter.js";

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
  if (src === "product") return "Quote Footer";
  if (/facebook|fb\.com|fb\.me|\bfb\b/.test(hay)) return "Facebook";
  if (/bluesky|bsky\.app/.test(hay)) return "Bluesky";
  if (/mastodon|mstdn|fosstodon/.test(hay)) return "Mastodon";
  if (/tumblr|t\.umblr\.com/.test(hay)) return "Tumblr";
  if (/google\.|\bgoogle\b/.test(hay)) return "Google";
  if (/bing\.|duckduckgo\.|search\.yahoo\.|search\.brave\./.test(hay)) return "Search";
  if (/reddit/.test(hay)) return "Reddit";
  return "Other";
}

export function buildExcludedAccountSets(rows = []) {
  const userIds = new Set();
  const emails = new Set();
  const customerIds = new Set();
  const subscriptionIds = new Set();
  for (const r of rows) {
    if (r.id != null) userIds.add(String(r.id));
    if (r.email) emails.add(String(r.email).trim().toLowerCase());
    if (r.stripe_customer_id) customerIds.add(String(r.stripe_customer_id).trim());
    if (r.stripe_subscription_id) subscriptionIds.add(String(r.stripe_subscription_id).trim());
  }
  return { userIds, emails, customerIds, subscriptionIds };
}

export function isExcludedStripeObject(obj, excluded) {
  if (!obj) return false;
  const sets = excluded || { userIds: new Set(), emails: new Set(), customerIds: new Set(), subscriptionIds: new Set() };
  const uidCandidates = [
    obj.client_reference_id,
    obj.metadata?.user_id,
    obj.subscription_details?.metadata?.user_id,
  ];
  for (const uid of uidCandidates) {
    if (uid != null && sets.userIds.has(String(uid).trim())) return true;
  }
  const cust = typeof obj.customer === "string" ? obj.customer : obj.customer?.id;
  if (cust && sets.customerIds.has(String(cust).trim())) return true;
  const sub = typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id;
  if (sub && sets.subscriptionIds.has(String(sub).trim())) return true;
  if (obj.id && sets.subscriptionIds.has(String(obj.id).trim())) return true;

  const emailCandidates = [
    obj.customer_details?.email,
    obj.customer_email,
    obj.customer?.email,
    obj.receipt_email,
  ];
  for (const email of emailCandidates) {
    const clean = String(email || "").trim().toLowerCase();
    if (!clean) continue;
    if (sets.emails.has(clean) || isTestEmail(clean)) return true;
  }
  return false;
}

export function filterStripeData({ subscriptions = [], checkouts = [], invoices = [] }, excluded) {
  const realSubs = subscriptions.filter((s) => !isExcludedStripeObject(s, excluded));
  const realCheckouts = checkouts.filter((c) => !isExcludedStripeObject(c, excluded));
  const realInvoices = invoices.filter((i) => !isExcludedStripeObject(i, excluded));

  let monthlyCount = 0;
  let yearlyCount = 0;
  let mrrCents = 0;
  const recentSubscriptions = [];

  for (const sub of realSubs) {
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

  const checkoutsStarted = realCheckouts.length;
  const checkoutsCompleted = realCheckouts.filter((c) => c.status === "complete").length;
  const abandonmentPct =
    checkoutsStarted > 0 ? Math.round(((checkoutsStarted - checkoutsCompleted) / checkoutsStarted) * 100) : 0;

  const recentCheckouts = realCheckouts.slice(0, 15).map((c) => ({
    id: c.id,
    status: c.status || "open",
    paymentStatus: c.payment_status || "",
    amountTotalCents: Number(c.amount_total || 0),
    customerEmail: c.customer_details?.email || c.customer_email || "",
    createdAt: c.created ? new Date(c.created * 1000).toISOString() : null,
  }));

  let totalRevenueCents = 0;
  for (const inv of realInvoices) {
    totalRevenueCents += Number(inv.amount_paid || 0);
  }

  return {
    activeSubscriptions: realSubs.length,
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
}

async function fetchStripeSummary(excludedSets) {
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

      const filtered = filterStripeData(
        {
          subscriptions: subsRes.data || [],
          checkouts: checkoutsRes.data || [],
          invoices: invoicesRes.data || [],
        },
        excludedSets,
      );

      const data = {
        configured: true,
        error: null,
        ...filtered,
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

  const REAL_U = realUserWhereSql("u");
  const REAL_BARE = realUserWhereSql("");
  const EXCLUDED_BARE = excludedUserWhereSql("");
  const EXCLUDED_USER_IDS = `SELECT id FROM users WHERE ${EXCLUDED_BARE}`;
  const EXCLUDED_SESSIONS = `SELECT session_id FROM analytics_sessions WHERE user_id IN (${EXCLUDED_USER_IDS})`;
  const LIKELY_BOT = `(COALESCE(webdriver, FALSE) = TRUE OR (
    screen_width = 800 AND screen_height = 600
    AND device_type = 'desktop'
    AND COALESCE(interacted, FALSE) = FALSE
    AND COALESCE(duration_seconds, 0) <= 5
    AND COALESCE(pageviews_count, 1) <= 1
    AND NOT EXISTS (
      SELECT 1 FROM analytics_pageviews bp
      WHERE bp.session_id = analytics_sessions.session_id AND bp.max_scroll_pct > 0
    )
    AND NOT EXISTS (
      SELECT 1 FROM analytics_events be
      WHERE be.session_id = analytics_sessions.session_id AND be.session_id <> ''
    )
  ))`;
  const LIKELY_BOT_SESSIONS = `SELECT session_id FROM analytics_sessions WHERE ${LIKELY_BOT}`;
  const REAL_SESS = `(user_id IS NULL OR user_id NOT IN (${EXCLUDED_USER_IDS})) AND NOT ${LIKELY_BOT}`;

  const REAL_PV = `(user_id IS NULL OR user_id NOT IN (${EXCLUDED_USER_IDS})) AND (session_id = '' OR session_id NOT IN (${EXCLUDED_SESSIONS})) AND (session_id = '' OR session_id NOT IN (${LIKELY_BOT_SESSIONS}))`;
  const REAL_EV = REAL_PV;

  const excludedAccountsRows = await sql(
    `SELECT id, email, stripe_customer_id, stripe_subscription_id FROM users WHERE ${EXCLUDED_BARE}`,
  );
  const excludedSets = buildExcludedAccountSets(excludedAccountsRows);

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
    funnelGenVisitsRes,
    funnelSignupViewsRes,
    funnelEventsBySourceRes,
    funnelUsersBySourceRes,
    usersListRes,
    recentPvRes,
    recentEvRes,
    stripeSummary,
    likelyBotRes,
    referralRes,
  ] = await Promise.all([
    sql(
      `SELECT COUNT(DISTINCT visitor_id)::INTEGER AS live_visitors
       FROM analytics_sessions
       WHERE last_seen_at >= NOW() - INTERVAL '5 minutes' AND ${REAL_SESS}`,
    ),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS total_views,
         COUNT(DISTINCT visitor_id)::INTEGER AS unique_visitors,
         COUNT(DISTINCT session_id)::INTEGER AS total_sessions,
         COALESCE(ROUND(AVG(duration_seconds)), 0)::INTEGER AS avg_page_duration,
         COALESCE(ROUND(AVG(max_scroll_pct)), 0)::INTEGER AS avg_scroll_pct
       FROM analytics_pageviews
       WHERE created_at >= $1::timestamptz AND ${REAL_PV}`,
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
       WHERE started_at >= $1::timestamptz AND ${REAL_SESS}`,
      [since],
    ),
    sql(
      `SELECT
         DATE_TRUNC('${bucketUnit}', created_at) AS bucket,
         COUNT(*)::INTEGER AS views,
         COUNT(DISTINCT visitor_id)::INTEGER AS visitors
       FROM analytics_pageviews
       WHERE created_at >= $1::timestamptz AND ${REAL_PV}
       GROUP BY 1
       ORDER BY 1 ASC`,
      [since],
    ),
    sql(
      `SELECT
         DATE_TRUNC('${bucketUnit}', created_at) AS bucket,
         COUNT(*)::INTEGER AS signups
       FROM users
       WHERE created_at >= $1::timestamptz AND ${REAL_BARE}
       GROUP BY 1
       ORDER BY 1 ASC`,
      [since],
    ),
    sql(
      `SELECT utm_source, referrer_host, COUNT(*)::INTEGER AS sessions, COUNT(DISTINCT visitor_id)::INTEGER AS visitors
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY utm_source, referrer_host`,
      [since],
    ),
    sql(
      `SELECT referrer_host AS domain, COUNT(*)::INTEGER AS sessions, COUNT(DISTINCT visitor_id)::INTEGER AS visitors
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND referrer_host <> '' AND ${REAL_SESS}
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
         AND ${REAL_SESS}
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
       WHERE created_at >= $1::timestamptz AND ${REAL_PV}
       GROUP BY path
       ORDER BY views DESC
       LIMIT 25`,
      [since],
    ),
    sql(
      `SELECT entry_path AS path, COUNT(*)::INTEGER AS entries
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY entry_path
       ORDER BY entries DESC
       LIMIT 15`,
      [since],
    ),
    sql(
      `SELECT exit_path AS path, COUNT(*)::INTEGER AS exits
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY exit_path
       ORDER BY exits DESC
       LIMIT 15`,
      [since],
    ),
    sql(
      `SELECT device_type AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY device_type ORDER BY count DESC`,
      [since],
    ),
    sql(
      `SELECT browser AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY browser ORDER BY count DESC LIMIT 10`,
      [since],
    ),
    sql(
      `SELECT os AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY os ORDER BY count DESC LIMIT 10`,
      [since],
    ),
    sql(
      `SELECT (screen_width::text || '×' || screen_height::text) AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz AND ${REAL_SESS} AND screen_width > 0 AND screen_height > 0
       GROUP BY screen_width, screen_height ORDER BY count DESC LIMIT 10`,
      [since],
    ),
    sql(
      `SELECT CASE WHEN country = '' THEN 'Unknown' ELSE country END AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY 1 ORDER BY count DESC LIMIT 12`,
      [since],
    ),
    sql(
      `SELECT CASE WHEN timezone = '' THEN 'Unknown' ELSE timezone END AS name, COUNT(*)::INTEGER AS count
       FROM analytics_sessions WHERE started_at >= $1::timestamptz AND ${REAL_SESS}
       GROUP BY 1 ORDER BY count DESC LIMIT 12`,
      [since],
    ),
    sql(
      `SELECT
         COUNT(*) FILTER (WHERE ${REAL_BARE})::INTEGER AS total_users,
         COUNT(*) FILTER (WHERE ${EXCLUDED_BARE})::INTEGER AS excluded_users,
         COUNT(*) FILTER (WHERE COALESCE(is_internal, FALSE) = TRUE)::INTEGER AS internal_users,
         COUNT(*) FILTER (WHERE ${REAL_BARE} AND plan = 'free')::INTEGER AS free_users,
         COUNT(*) FILTER (WHERE ${REAL_BARE} AND plan = 'monthly')::INTEGER AS monthly_users,
         COUNT(*) FILTER (WHERE ${REAL_BARE} AND plan = 'yearly')::INTEGER AS yearly_users
       FROM users`,
    ),
    sql(`SELECT COUNT(*)::INTEGER AS count FROM users WHERE created_at >= $1::timestamptz AND ${REAL_BARE}`, [since]),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS total_estimates,
         COALESCE(SUM(e.total_cents), 0)::BIGINT AS total_quoted_cents,
         COALESCE(SUM(e.total_cents) FILTER (WHERE e.status IN ('accepted', 'invoiced') OR e.approved_at IS NOT NULL), 0)::BIGINT AS total_approved_cents,
         COUNT(*) FILTER (WHERE e.created_at >= $1::timestamptz)::INTEGER AS estimates_in_range
       FROM estimates e
       JOIN users u ON u.id = e.owner_id
       WHERE ${REAL_U}`,
      [since],
    ),
    sql(
      `SELECT e.status, COUNT(*)::INTEGER AS count, COALESCE(SUM(e.total_cents), 0)::BIGINT AS total_cents
       FROM estimates e
       JOIN users u ON u.id = e.owner_id
       WHERE ${REAL_U}
       GROUP BY e.status
       ORDER BY count DESC`,
    ),
    sql(
      `SELECT
         CASE
           WHEN e.sent_via = 'sms' THEN 'Text'
           WHEN e.sent_via = 'email' THEN 'Email'
           WHEN e.sent_via = 'both' THEN 'Both'
           ELSE 'Link / Unspecified'
         END AS channel,
         COUNT(*)::INTEGER AS count
       FROM estimates e
       JOIN users u ON u.id = e.owner_id
       WHERE e.sent_at IS NOT NULL AND ${REAL_U}
       GROUP BY 1
       ORDER BY count DESC`,
    ),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS total_free_estimates,
         COUNT(*) FILTER (WHERE e.created_at >= $1::timestamptz)::INTEGER AS month_free_estimates
       FROM estimates e
       JOIN users u ON u.id = e.owner_id
       WHERE u.plan = 'free' AND ${REAL_U}`,
      [monthStart],
    ),
    sql(
      `WITH per_user AS (
         SELECT u.id, COUNT(e.id) FILTER (WHERE e.created_at >= $1::timestamptz)::INTEGER AS used
         FROM users u
         LEFT JOIN estimates e ON e.owner_id = u.id
         WHERE u.plan = 'free' AND ${REAL_U}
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
         COUNT(*) FILTER (WHERE i.status = 'paid')::INTEGER AS paid_invoices,
         COUNT(*) FILTER (WHERE i.status = 'unpaid')::INTEGER AS unpaid_invoices,
         COALESCE(SUM(i.total_cents) FILTER (WHERE i.status = 'paid'), 0)::BIGINT AS paid_cents,
         COALESCE(SUM(i.total_cents) FILTER (WHERE i.status = 'unpaid'), 0)::BIGINT AS unpaid_cents,
         COUNT(*) FILTER (WHERE i.reminded_at IS NOT NULL)::INTEGER AS reminders_sent
       FROM invoices i
       JOIN users u ON u.id = i.owner_id
       WHERE ${REAL_U}`,
    ),
    sql(
      `SELECT COUNT(*)::INTEGER AS count
       FROM saved_items si
       JOIN users u ON u.id = si.owner_id
       WHERE ${REAL_U}`,
    ),
    sql("SELECT COUNT(*)::INTEGER AS count FROM demo_requests"),
    sql(
      `SELECT
         (SELECT COUNT(DISTINCT visitor_id)::INTEGER FROM analytics_pageviews WHERE created_at >= $1::timestamptz AND ${REAL_PV}) AS visitors,
         (SELECT COUNT(*)::INTEGER FROM users WHERE created_at >= $1::timestamptz AND ${REAL_BARE}) AS signups,
         (SELECT COUNT(DISTINCT e.owner_id)::INTEGER FROM estimates e JOIN users u ON u.id = e.owner_id WHERE e.created_at >= $1::timestamptz AND ${REAL_U}) AS created_estimate,
         (SELECT COUNT(DISTINCT e.owner_id)::INTEGER FROM estimates e JOIN users u ON u.id = e.owner_id WHERE e.sent_at IS NOT NULL AND e.sent_at >= $1::timestamptz AND ${REAL_U}) AS sent_estimate,
         (SELECT COUNT(*)::INTEGER FROM analytics_events WHERE created_at >= $1::timestamptz AND event_name IN ('free_limit_hit', 'cta_upgrade') AND ${REAL_EV}) AS hit_limit_or_upgrade,
         (SELECT COUNT(*)::INTEGER FROM analytics_events WHERE created_at >= $1::timestamptz AND event_name = 'checkout_started' AND ${REAL_EV}) AS checkout_started,
         (SELECT COUNT(*)::INTEGER FROM users WHERE plan IN ('monthly', 'yearly') AND ${REAL_BARE}) AS paid_subscribers`,
      [since],
    ),
    // Funnel by source: generator visits
    sql(
      `SELECT
         COALESCE(NULLIF(s.utm_source, ''), pv.utm_source, '') AS utm_source,
         COALESCE(NULLIF(s.utm_medium, ''), pv.utm_medium, '') AS utm_medium,
         COALESCE(NULLIF(s.utm_campaign, ''), pv.utm_campaign, '') AS utm_campaign,
         COALESCE(NULLIF(s.referrer_host, ''), pv.referrer_host, '') AS referrer_host,
         COUNT(DISTINCT pv.session_id)::INTEGER AS count
       FROM analytics_pageviews pv
       LEFT JOIN analytics_sessions s ON s.session_id = pv.session_id
       WHERE pv.created_at >= $1::timestamptz
         AND (pv.path = '/free-quote-generator' OR pv.path LIKE '/free-quote-generator/%')
         AND (pv.user_id IS NULL OR pv.user_id NOT IN (${EXCLUDED_USER_IDS}))
         AND (pv.session_id = '' OR pv.session_id NOT IN (${EXCLUDED_SESSIONS}))
         AND (pv.session_id = '' OR pv.session_id NOT IN (${LIKELY_BOT_SESSIONS}))
       GROUP BY 1, 2, 3, 4`,
      [since],
    ),
    // Funnel by source: signup page views
    sql(
      `SELECT
         COALESCE(NULLIF(s.utm_source, ''), pv.utm_source, '') AS utm_source,
         COALESCE(NULLIF(s.utm_medium, ''), pv.utm_medium, '') AS utm_medium,
         COALESCE(NULLIF(s.utm_campaign, ''), pv.utm_campaign, '') AS utm_campaign,
         COALESCE(NULLIF(s.referrer_host, ''), pv.referrer_host, '') AS referrer_host,
         COUNT(DISTINCT pv.session_id)::INTEGER AS count
       FROM analytics_pageviews pv
       LEFT JOIN analytics_sessions s ON s.session_id = pv.session_id
       WHERE pv.created_at >= $1::timestamptz
         AND pv.path = '/signup'
         AND (pv.user_id IS NULL OR pv.user_id NOT IN (${EXCLUDED_USER_IDS}))
         AND (pv.session_id = '' OR pv.session_id NOT IN (${EXCLUDED_SESSIONS}))
         AND (pv.session_id = '' OR pv.session_id NOT IN (${LIKELY_BOT_SESSIONS}))
       GROUP BY 1, 2, 3, 4`,
      [since],
    ),
    // Funnel by source: generator_draft_started, generator_send_clicked, cta_upgrade/checkout_started
    sql(
      `SELECT
         ev.event_name,
         COALESCE(NULLIF(u.utm_source, ''), s.utm_source, '') AS utm_source,
         COALESCE(NULLIF(u.utm_medium, ''), s.utm_medium, '') AS utm_medium,
         COALESCE(NULLIF(u.utm_campaign, ''), s.utm_campaign, '') AS utm_campaign,
         COALESCE(NULLIF(u.referrer_host, ''), s.referrer_host, '') AS referrer_host,
         COUNT(DISTINCT COALESCE(NULLIF(ev.session_id, ''), CASE WHEN ev.user_id IS NOT NULL THEN 'u:' || ev.user_id::text ELSE 'e:' || ev.id::text END))::INTEGER AS count
       FROM analytics_events ev
       LEFT JOIN analytics_sessions s ON s.session_id = ev.session_id AND ev.session_id <> ''
       LEFT JOIN users u ON u.id = ev.user_id
       WHERE ev.created_at >= $1::timestamptz
         AND ev.event_name IN ('generator_draft_started', 'generator_send_clicked', 'cta_upgrade', 'checkout_started')
         AND (ev.user_id IS NULL OR ev.user_id NOT IN (${EXCLUDED_USER_IDS}))
         AND (ev.session_id = '' OR ev.session_id NOT IN (${EXCLUDED_SESSIONS}))
         AND (ev.session_id = '' OR ev.session_id NOT IN (${LIKELY_BOT_SESSIONS}))
       GROUP BY 1, 2, 3, 4, 5`,
      [since],
    ),
    // Funnel by source: signups, first estimate sent, paid
    sql(
      `SELECT
         u.utm_source,
         u.utm_medium,
         u.utm_campaign,
         u.referrer_host,
         COUNT(*)::INTEGER AS signups,
         COUNT(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM estimates e WHERE e.owner_id = u.id AND e.sent_at IS NOT NULL
         ))::INTEGER AS first_estimate_sent,
         COUNT(*) FILTER (WHERE u.plan IN ('monthly', 'yearly'))::INTEGER AS paid
       FROM users u
       WHERE u.created_at >= $1::timestamptz AND ${REAL_U}
       GROUP BY u.utm_source, u.utm_medium, u.utm_campaign, u.referrer_host`,
      [since],
    ),
    sql(
      `SELECT
         u.id,
         u.business_name,
         u.email,
         u.is_internal,
         u.plan,
         u.utm_source,
         u.utm_medium,
         u.utm_campaign,
         u.referrer_host,
         u.landing_path,
         u.internal_source,
         u.internal_steps_json,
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
       WHERE ${REAL_PV}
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
       WHERE ${REAL_EV}
       ORDER BY created_at DESC
       LIMIT 40`,
    ),
    fetchStripeSummary(excludedSets),
    sql(
      `SELECT
         COUNT(*)::INTEGER AS sessions,
         COUNT(DISTINCT visitor_id)::INTEGER AS visitors,
         COUNT(*) FILTER (WHERE COALESCE(webdriver, FALSE) = TRUE)::INTEGER AS webdriver_sessions,
         COUNT(*) FILTER (WHERE screen_width = 800 AND screen_height = 600 AND device_type = 'desktop')::INTEGER AS default_screen_sessions
       FROM analytics_sessions
       WHERE started_at >= $1::timestamptz
         AND (user_id IS NULL OR user_id NOT IN (${EXCLUDED_USER_IDS}))
         AND ${LIKELY_BOT}` ,
      [since],
    ),
    sql(
      `SELECT COUNT(*)::INTEGER AS referral_signups
       FROM users u
       WHERE u.referred_by IS NOT NULL
         AND u.created_at >= $1::timestamptz
         AND ${REAL_U}
         AND u.referred_by NOT IN (${EXCLUDED_USER_IDS})`,
      [since],
    ),
  ]);

  const pv = pvSummaryRes[0] || {};
  const sess = sessSummaryRes[0] || {};
  const ut = usersTotalsRes[0] || {};
  const est = estTotalsRes[0] || {};
  const freeEst = freeEstRes[0] || {};
  const freeBuckets = freeTierBucketsRes[0] || {};
  const inv = invTotalsRes[0] || {};
  const fn = funnelRes[0] || {};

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

  const channelMap = new Map();
  for (const row of sourcesRawRes) {
    const ch = classifyChannel(row.utm_source, row.referrer_host);
    const cur = channelMap.get(ch) || { channel: ch, sessions: 0, visitors: 0 };
    cur.sessions += Number(row.sessions || 0);
    cur.visitors += Number(row.visitors || 0);
    channelMap.set(ch, cur);
  }
  const channels = Array.from(channelMap.values()).sort((a, b) => b.sessions - a.sessions);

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

  // Build source-split acquisition & conversion funnel
  const sourceFunnelMap = new Map();
  const getSourceBucket = (row) => {
    const key = classifyOriginalSource(row);
    let b = sourceFunnelMap.get(key);
    if (!b) {
      b = {
        source: key,
        generatorVisits: 0,
        generatorDraftsStarted: 0,
        generatorSendClicks: 0,
        signupPageViews: 0,
        signups: 0,
        firstEstimateSent: 0,
        upgradeClicks: 0,
        paid: 0,
      };
      sourceFunnelMap.set(key, b);
    }
    return b;
  };

  for (const r of funnelGenVisitsRes) {
    getSourceBucket(r).generatorVisits += Number(r.count || 0);
  }
  for (const r of funnelSignupViewsRes) {
    getSourceBucket(r).signupPageViews += Number(r.count || 0);
  }
  for (const r of funnelEventsBySourceRes) {
    const b = getSourceBucket(r);
    const n = Number(r.count || 0);
    if (r.event_name === "generator_draft_started") b.generatorDraftsStarted += n;
    else if (r.event_name === "generator_send_clicked") b.generatorSendClicks += n;
    else if (r.event_name === "cta_upgrade" || r.event_name === "checkout_started") b.upgradeClicks += n;
  }
  for (const r of funnelUsersBySourceRes) {
    const b = getSourceBucket(r);
    b.signups += Number(r.signups || 0);
    b.firstEstimateSent += Number(r.first_estimate_sent || 0);
    b.paid += Number(r.paid || 0);
  }

  const funnelBySource = Array.from(sourceFunnelMap.values()).sort((a, b) => {
    const scoreA = a.paid * 1000 + a.signups * 100 + a.generatorVisits * 10 + a.signupPageViews;
    const scoreB = b.paid * 1000 + b.signups * 100 + b.generatorVisits * 10 + b.signupPageViews;
    return scoreB - scoreA || a.source.localeCompare(b.source);
  });

  const funnelTotals = funnelBySource.reduce(
    (acc, r) => {
      acc.generatorVisits += r.generatorVisits;
      acc.generatorDraftsStarted += r.generatorDraftsStarted;
      acc.generatorSendClicks += r.generatorSendClicks;
      acc.signupPageViews += r.signupPageViews;
      acc.signups += r.signups;
      acc.firstEstimateSent += r.firstEstimateSent;
      acc.upgradeClicks += r.upgradeClicks;
      acc.paid += r.paid;
      return acc;
    },
    {
      generatorVisits: 0,
      generatorDraftsStarted: 0,
      generatorSendClicks: 0,
      signupPageViews: 0,
      signups: 0,
      firstEstimateSent: 0,
      upgradeClicks: 0,
      paid: 0,
    },
  );

  // Build funnel with step-to-step conversion rates
  const funnelSteps = [
    { key: "visitors", label: "Visitors", count: Number(fn.visitors || 0) },
    { key: "generator_visits", label: "Generator Visits", count: funnelTotals.generatorVisits },
    { key: "generator_drafts_started", label: "Generator Drafts Started", count: funnelTotals.generatorDraftsStarted },
    { key: "generator_send_clicks", label: "Generator Send Clicks", count: funnelTotals.generatorSendClicks },
    { key: "signup_page_views", label: "Signup Page Views", count: funnelTotals.signupPageViews },
    { key: "signups", label: "Signups", count: Number(fn.signups || 0) },
    { key: "first_estimate_sent", label: "First Estimate Sent", count: funnelTotals.firstEstimateSent },
    { key: "upgrade_clicks", label: "Upgrade Clicks", count: funnelTotals.upgradeClicks },
    { key: "paid", label: "Paid Subscriber", count: activePaid },
  ].map((step, idx, arr) => {
    const prev = idx > 0 ? arr[idx - 1].count : 0;
    const rate = idx === 0 ? 100 : prev > 0 ? Math.min(100, Math.round((step.count / prev) * 100)) : 0;
    return { ...step, rate };
  });

  const homepageVisitRows = await sql(
    `SELECT
       pv.created_at,
       pv.duration_seconds,
       pv.max_scroll_pct,
       COALESCE(NULLIF(pv.utm_source, ''), NULLIF(s.utm_source, ''), NULLIF(pv.referrer_host, ''), NULLIF(s.referrer_host, ''), 'Direct') AS source,
       COALESCE(s.device_type, '') AS device_type,
       COALESCE(s.browser, '') AS browser,
       COALESCE(s.os, '') AS os,
       COALESCE(s.screen_width, 0) AS screen_width,
       COALESCE(s.screen_height, 0) AS screen_height,
       COALESCE(s.country, '') AS country,
       COALESCE(s.interacted, FALSE) AS interacted,
       COALESCE(NULLIF(pv.utm_campaign, ''), NULLIF(s.utm_campaign, ''), '') AS utm_campaign,
       CASE WHEN pv.session_id <> '' AND pv.session_id IN (${LIKELY_BOT_SESSIONS}) THEN TRUE ELSE FALSE END AS likely_bot,
       CASE WHEN (pv.user_id IS NOT NULL AND pv.user_id IN (${EXCLUDED_USER_IDS})) OR (pv.session_id <> '' AND pv.session_id IN (${EXCLUDED_SESSIONS})) THEN TRUE ELSE FALSE END AS internal_account
     FROM analytics_pageviews pv
     LEFT JOIN analytics_sessions s ON s.session_id = pv.session_id
     WHERE pv.path = '/'
       AND pv.created_at >= $1::timestamptz
     ORDER BY pv.created_at DESC
     LIMIT 500`,
    [since],
  );
  const homepageVisits = homepageVisitRows.map((row) => ({
    landedAt: new Date(row.created_at).toISOString(),
    source: row.source || "Direct",
    utmCampaign: row.utm_campaign || "",
    device: row.device_type || "",
    browser: row.browser || "",
    os: row.os || "",
    screen: `${Number(row.screen_width || 0)}x${Number(row.screen_height || 0)}`,
    country: row.country || "",
    durationSeconds: Number(row.duration_seconds || 0),
    scrollPct: Number(row.max_scroll_pct || 0),
    interacted: Boolean(row.interacted),
    likelyBot: Boolean(row.likely_bot),
    internalAccount: Boolean(row.internal_account),
  }));
  const countedHome = homepageVisits.filter((v) => !v.likelyBot && !v.internalAccount);
  const sumDur = countedHome.reduce((n, v) => n + v.durationSeconds, 0);
  const homepageSummary = {
    visits: homepageVisits.length,
    countedVisits: countedHome.length,
    likelyBotVisits: homepageVisits.filter((v) => v.likelyBot).length,
    internalAccountVisits: homepageVisits.filter((v) => v.internalAccount).length,
    avgDurationSeconds: countedHome.length ? Math.round(sumDur / countedHome.length) : 0,
    zeroDurationVisits: countedHome.filter((v) => v.durationSeconds === 0).length,
    note: "Homepage pageviews in this range, including likely-bot and internal-account visits flagged separately. No IP addresses or emails.",
  };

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
      testSignups: Number(ut.excluded_users || 0),
      internalSignups: Number(ut.internal_users || 0),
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
    funnelTotals,
    funnelBySource,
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
    users: usersListRes.map((u) => {
      const isInternal = Boolean(u.is_internal);
      const isTest = isTestEmail(u.email);
      let internalSteps = [];
      try {
        const parsed = JSON.parse(u.internal_steps_json || "[]");
        if (Array.isArray(parsed)) internalSteps = parsed;
      } catch {
        internalSteps = [];
      }
      return {
        id: u.id,
        businessName: u.business_name,
        email: u.email,
        isInternal,
        isTest,
        isExcluded: isInternal || isTest,
        plan: u.plan,
        utmSource: u.utm_source || "",
        utmMedium: u.utm_medium || "",
        utmCampaign: u.utm_campaign || "",
        referrerHost: u.referrer_host || "",
        landingPath: u.landing_path || "",
        internalSource: u.internal_source || "",
        internalSteps,
        estimatesThisMonth: Number(u.estimates_this_month || 0),
        estimatesTotal: Number(u.estimates_total || 0),
        invoicesTotal: Number(u.invoices_total || 0),
        lastActive: u.last_active ? new Date(u.last_active).toISOString() : null,
        createdAt: u.created_at ? new Date(u.created_at).toISOString() : null,
      };
    }),
    likelyBots: {
      sessions: Number(likelyBotRes[0]?.sessions || 0),
      visitors: Number(likelyBotRes[0]?.visitors || 0),
      webdriverSessions: Number(likelyBotRes[0]?.webdriver_sessions || 0),
      defaultScreenSessions: Number(likelyBotRes[0]?.default_screen_sessions || 0),
      note: 'Likely automated sessions are kept in history and left out of the traffic and funnel numbers above. A country by itself is never treated as a bot.',
    },
    referrals: {
      signups: Number(referralRes[0]?.referral_signups || 0),
    },
    audience: {
      devices: devicesRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      browsers: browsersRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      os: osRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      screens: screensRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      countries: countriesRes.map((r) => ({ name: r.name, count: Number(r.count) })),
      timezones: timezonesRes.map((r) => ({ name: r.name, count: Number(r.count) })),
    },
    activity,
    homepageVisits: {
      summary: homepageSummary,
      visits: homepageVisits,
    },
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

  push("FUNNEL BY SOURCE", "Source", "Gen Visits / Drafts / Send", "Signup Views / Signups", "1st Est Sent / Upgrade Clicks", "Paid");
  for (const f of data.funnelBySource || []) {
    push(
      "FUNNEL",
      f.source,
      `${f.generatorVisits} / ${f.generatorDraftsStarted} / ${f.generatorSendClicks}`,
      `${f.signupPageViews} / ${f.signups}`,
      `${f.firstEstimateSent} / ${f.upgradeClicks}`,
      f.paid,
    );
  }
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
