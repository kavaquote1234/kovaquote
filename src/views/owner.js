import { APP_NAME } from "../lib/config.js";
import { escapeHtml } from "../lib/security.js";

export function renderOwnerLoginPage({ error = "", locked = false } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <meta name="referrer" content="no-referrer">
  <title>Owner Access — ${escapeHtml(APP_NAME)}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/owner.css">
</head>
<body class="owner-login-body">
  <main class="login-card">
    <div class="login-brand">
      <img src="/logo-mark.svg" alt="" width="28" height="28">
      <span>${escapeHtml(APP_NAME)}</span>
      <span class="badge-private">OWNER ONLY</span>
    </div>
    <h1 class="login-title">Private Analytics Ledger</h1>
    <p class="login-sub">Enter your owner passcode to unlock full site telemetry, funnel, and revenue data.</p>
    ${error ? `<div class="alert-error" role="alert">${escapeHtml(error)}</div>` : ""}
    <form method="post" action="/owner/login" class="login-form" autocomplete="off">
      <label class="field-label" for="passcode">Owner Passcode</label>
      <input
        id="passcode"
        name="passcode"
        type="password"
        class="field-input"
        required
        autofocus
        autocomplete="current-password"
        placeholder="••••••••••••••••••••••••"
        ${locked ? "disabled" : ""}
      >
      <button type="submit" class="btn-primary btn-full" ${locked ? "disabled" : ""}>Unlock Dashboard</button>
    </form>
  </main>
</body>
</html>`;
}

export function renderOwnerDashboardPage() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <meta name="referrer" content="no-referrer">
  <title>Owner Analytics — ${escapeHtml(APP_NAME)}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/owner.css">
</head>
<body class="owner-body">
  <header class="owner-header">
    <div class="owner-container header-row">
      <div class="header-left">
        <div class="brand-lock">
          <img src="/logo-mark.svg" alt="" width="26" height="26">
          <span class="brand-title">${escapeHtml(APP_NAME)}</span>
          <span class="badge-private">OWNER</span>
        </div>
        <div class="live-pill" id="live-pill" title="Active visitors in the last 5 minutes">
          <span class="live-dot"></span>
          <span id="live-count">0</span> live
        </div>
      </div>

      <div class="header-controls">
        <div class="range-tabs" role="tablist" aria-label="Date range">
          <button type="button" class="range-btn" data-range="today">Today</button>
          <button type="button" class="range-btn" data-range="24h">24h</button>
          <button type="button" class="range-btn is-active" data-range="7d">7d</button>
          <button type="button" class="range-btn" data-range="30d">30d</button>
          <button type="button" class="range-btn" data-range="all">All Time</button>
        </div>

        <label class="toggle-wrap" title="Auto-refresh every 30 seconds">
          <input type="checkbox" id="auto-refresh-toggle">
          <span>30s Auto</span>
        </label>

        <button type="button" class="btn-secondary" id="refresh-btn">Refresh</button>
        <a class="btn-secondary" id="export-csv-btn" href="/api/owner/export.csv?range=7d">Export CSV</a>

        <form method="post" action="/owner/logout" class="inline-form">
          <button type="submit" class="btn-ghost">Log out</button>
        </form>
      </div>
    </div>
  </header>

  <main class="owner-container owner-main">
    <div class="status-bar">
      <span id="status-text">Loading live data…</span>
      <span class="mono" id="generated-at"></span>
    </div>

    <div id="error-banner" class="alert-error" hidden></div>

    <!-- 1. Executive KPIs -->
    <section class="section" aria-label="Executive KPIs">
      <div class="kpi-grid" id="kpi-grid"></div>
    </section>

    <section class="section card" aria-label="Likely bots and referrals">
      <div class="card-head">
        <div>
          <h2 class="card-title">Likely bots and referrals</h2>
          <p class="card-sub">Likely automated sessions stay in history and are left out of the traffic and funnel numbers. A country alone is not treated as a bot.</p>
        </div>
      </div>
      <div class="mini-kpi-grid" id="quality-kpis"></div>
    </section>

    <!-- 2. Traffic Trend Chart -->
    <section class="section card" aria-label="Traffic Trend">
      <div class="card-head">
        <div>
          <h2 class="card-title">Traffic &amp; Signup Trend</h2>
          <p class="card-sub" id="trend-sub">Pageviews, unique visitors, and signups over time</p>
        </div>
        <div class="chart-legend">
          <span class="legend-item"><i class="swatch swatch-views"></i>Pageviews</span>
          <span class="legend-item"><i class="swatch swatch-visitors"></i>Unique Visitors</span>
          <span class="legend-item"><i class="swatch swatch-signups"></i>Signups</span>
        </div>
      </div>
      <div class="chart-wrap" id="trend-chart"></div>
    </section>

    <!-- 3. Conversion Funnel + Engagement Summary -->
    <section class="section grid-2">
      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Conversion Funnel</h2>
            <p class="card-sub">Visitor to paid subscriber progression</p>
          </div>
        </div>
        <div id="funnel-list" class="funnel-list"></div>
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Engagement &amp; Retention</h2>
            <p class="card-sub">Session depth, bounce rate, and new vs returning</p>
          </div>
        </div>
        <div id="engagement-panel"></div>
      </div>
    </section>

    <!-- 3b. Funnel by Original Source -->
    <section class="section card" aria-label="Funnel by Original Source">
      <div class="card-head">
        <div>
          <h2 class="card-title">Funnel by Original Source</h2>
          <p class="card-sub">Generator visits through paid conversion, split by first-touch external source (internal and test accounts excluded)</p>
        </div>
      </div>
      <div class="table-wrap" id="funnel-by-source-table"></div>
    </section>

    <!-- 4. Subscribers & Revenue (DB + Live Stripe) -->
    <section class="section card" aria-label="Subscribers and Revenue">
      <div class="card-head">
        <div>
          <h2 class="card-title">Subscribers &amp; Revenue</h2>
          <p class="card-sub" id="stripe-status-sub">Database plans + Live Stripe summary</p>
        </div>
      </div>
      <div id="revenue-kpis" class="mini-kpi-grid"></div>
      <div class="grid-2 mt-16">
        <div>
          <h3 class="sub-title">Recent Stripe Checkouts</h3>
          <div class="table-wrap" id="stripe-checkouts-table"></div>
        </div>
        <div>
          <h3 class="sub-title">Active Stripe Subscriptions</h3>
          <div class="table-wrap" id="stripe-subs-table"></div>
        </div>
      </div>
    </section>

    <!-- 5. Free Quote Uses & Product Usage -->
    <section class="section card" aria-label="Free Quote Uses and Product Usage">
      <div class="card-head">
        <div>
          <h2 class="card-title">Free Quote Uses &amp; Product Usage</h2>
          <p class="card-sub">Free-tier meter buckets, estimates, invoices, and send channels</p>
        </div>
      </div>
      <div id="product-kpis" class="mini-kpi-grid"></div>
      <div class="grid-3 mt-16">
        <div>
          <h3 class="sub-title">Free-Tier Usage (This Month)</h3>
          <div id="free-buckets"></div>
        </div>
        <div>
          <h3 class="sub-title">Estimates by Status</h3>
          <div id="estimates-status"></div>
        </div>
        <div>
          <h3 class="sub-title">Send Channels</h3>
          <div id="send-channels"></div>
        </div>
      </div>
    </section>

    <!-- 6. Traffic Sources & Acquisition -->
    <section class="section card" aria-label="Traffic Sources and Acquisition">
      <div class="card-head">
        <div>
          <h2 class="card-title">Traffic Sources &amp; Acquisition</h2>
          <p class="card-sub">Channels, top referrer domains, and UTM campaigns</p>
        </div>
      </div>
      <div class="grid-2">
        <div>
          <h3 class="sub-title">Channels</h3>
          <div id="channels-bars"></div>
        </div>
        <div>
          <h3 class="sub-title">Top Referrer Domains</h3>
          <div class="table-wrap" id="referrers-table"></div>
        </div>
      </div>
      <div class="mt-16">
        <h3 class="sub-title">UTM Breakdown</h3>
        <div class="table-wrap" id="utm-table"></div>
      </div>
    </section>

    <!-- 7. Pages & Engagement -->
    <section class="section card" aria-label="Pages Visited">
      <div class="card-head">
        <div>
          <h2 class="card-title">Pages Visited</h2>
          <p class="card-sub">Views, unique visitors, active time on page, scroll depth, entries, and exits</p>
        </div>
      </div>
      <div class="table-wrap" id="top-pages-table"></div>
      <div class="grid-2 mt-16">
        <div>
          <h3 class="sub-title">Top Landing Pages</h3>
          <div class="table-wrap" id="landing-pages-table"></div>
        </div>
        <div>
          <h3 class="sub-title">Top Exit Pages</h3>
          <div class="table-wrap" id="exit-pages-table"></div>
        </div>
      </div>
    </section>

    <!-- 8. Users Table -->
    <section class="section card" aria-label="Users">
      <div class="card-head">
        <div>
          <h2 class="card-title">Users &amp; Activity</h2>
          <p class="card-sub">Recent signups, plans, monthly/total estimates, invoices, and last active</p>
        </div>
      </div>
      <div class="table-wrap" id="users-table"></div>
    </section>

    <!-- 9. Audience Tech & Geo -->
    <section class="section card" aria-label="Audience Tech and Geo">
      <div class="card-head">
        <div>
          <h2 class="card-title">Audience Tech &amp; Geo</h2>
          <p class="card-sub">Devices, browsers, OS, screen resolutions, countries, and timezones</p>
        </div>
      </div>
      <div class="grid-3">
        <div><h3 class="sub-title">Devices</h3><div id="aud-devices"></div></div>
        <div><h3 class="sub-title">Browsers</h3><div id="aud-browsers"></div></div>
        <div><h3 class="sub-title">Operating Systems</h3><div id="aud-os"></div></div>
        <div><h3 class="sub-title">Screen Resolutions</h3><div id="aud-screens"></div></div>
        <div><h3 class="sub-title">Countries</h3><div id="aud-countries"></div></div>
        <div><h3 class="sub-title">Timezones</h3><div id="aud-timezones"></div></div>
      </div>
    </section>

    <!-- 10. Live Activity Stream -->
    <section class="section card" aria-label="Live Activity Stream">
      <div class="card-head">
        <div>
          <h2 class="card-title">Live Activity Stream</h2>
          <p class="card-sub">Most recent 50 pageviews and product events</p>
        </div>
      </div>
      <div class="table-wrap" id="activity-table"></div>
    </section>
  </main>

  <script src="/owner.js" defer></script>
</body>
</html>`;
}
