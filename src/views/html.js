import { APP_NAME, canonicalBaseUrl } from "../lib/config.js";
import { daysUntilValidUntil, isoDateParts } from "../lib/dates.js";
import { escapeHtml } from "../lib/security.js";

export const STATUS_LABELS = {
  draft: "Draft",
  sent: "Sent",
  changes_requested: "Changes requested",
  accepted: "Accepted",
  invoiced: "Invoiced",
  declined: "Declined",
  unpaid: "Unpaid",
  paid: "Paid",
};

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrowLeft: '<path d="M19 12H5m0 0 6 6m-6-6 6-6"/>',
  arrowRight: '<path d="M5 12h14m0 0-5-5m5 5-5 5"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  send: '<path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4 20-7Z"/>',
  printer: '<path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
  download: '<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.1l1.4-1.4a5 5 0 0 0-7.1-7.1L10.5 6"/><path d="M14 11a5 5 0 0 0-7.5-.1L5.1 12.3a5 5 0 0 0 7.1 7.1L13.5 18"/>',
  user: '<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="4"/>',
  invoice: '<path d="M7 3h10v18l-2-1.2L13 21l-2-1.2L9 21l-2-1.2V3z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  wallet: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1"/>',
};

export function icon(name, cls = "icon") {
  const path = ICONS[name] || "";
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function brandLockup({ inverse = false } = {}) {
  const mark = inverse ? "/logo-mark.svg" : "/logo-mark.svg";
  return `<img class="brand-icon" src="${mark}" alt="" width="32" height="32"><span class="brand-word">${escapeHtml(APP_NAME)}</span>`;
}

export function statusPill(status) {
  const safe = status === "paid" ? "paid" : status;
  const label = STATUS_LABELS[safe] || safe;
  return `<span class="status-pill status-${escapeHtml(safe)}"><span class="status-dot" aria-hidden="true"></span>${escapeHtml(label)}</span>`;
}

export function formatShortDate(iso, timeZone = "") {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const opts = { month: "short", day: "numeric", year: "numeric" };
  if (timeZone) opts.timeZone = timeZone;
  return d.toLocaleDateString("en-US", opts);
}

export function parseIsoDate(value) {
  const parts = isoDateParts(value);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day);
}

export function formatValidUntil(value) {
  if (!value) return "";
  const parts = isoDateParts(value);
  if (!parts) return String(value);
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function calendarDaysAgo(iso) {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const now = new Date();
  const startThen = Date.UTC(then.getFullYear(), then.getMonth(), then.getDate());
  const startNow = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((startNow - startThen) / 86400000));
}

export function sentAgoLabel(iso) {
  const days = calendarDaysAgo(iso);
  if (days == null) return "";
  if (days === 0) return "Sent today";
  if (days === 1) return "Sent 1 day ago";
  return `Sent ${days} days ago`;
}

export function invoiceSentAgoLabel(invoice) {
  if (!invoice?.sent_at) return "Not sent yet";
  return sentAgoLabel(invoice.sent_at);
}

const SHORT_ZONE_LABELS = {
  "America/New_York": "ET",
  "America/Chicago": "CT",
  "America/Denver": "MT",
  "America/Phoenix": "MST",
  "America/Los_Angeles": "PT",
  "America/Anchorage": "AKT",
  "Pacific/Honolulu": "HT",
  "America/Puerto_Rico": "AST",
  UTC: "UTC",
};

export function shortTimeZoneLabel(timeZone, at = new Date()) {
  const zone = String(timeZone || "").trim() || "America/Los_Angeles";
  if (SHORT_ZONE_LABELS[zone]) return SHORT_ZONE_LABELS[zone];
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(at);
    return parts.find((part) => part.type === "timeZoneName")?.value || zone;
  } catch {
    return zone;
  }
}

export function businessDisplayTimeZone(source = {}) {
  if (source?.timezone_confirmed && source.timezone) return source.timezone;
  const saved = String(source?.timezone || "").trim();
  if (saved && saved !== "America/New_York" && saved !== "UTC") return saved;
  return "America/Los_Angeles";
}

export function formatApprovalStamp(iso, timeZone = "UTC") {
  if (!iso) return { date: "", time: "", zone: timeZone || "UTC" };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: String(iso), time: "", zone: timeZone || "UTC" };
  const zone = timeZone || "UTC";
  return {
    date: date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: zone }),
    time: date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone }),
    zone: shortTimeZoneLabel(zone, date),
  };
}

export function approvalRecordLine(record, displayTimeZone = "") {
  if (!record) return "";
  const zone = displayTimeZone || record.display_timezone || (record.timezone && record.timezone !== "UTC" ? record.timezone : "America/Los_Angeles");
  const stamp = formatApprovalStamp(record.approved_at, zone);
  return `Approved by ${record.approver_name || "Customer"} on ${stamp.date} at ${stamp.time} ${stamp.zone}`;
}

export function invoiceReminderSmsBody({
  customerName,
  docNumber,
  amountLabel,
  shareUrl,
  businessName,
  depositLabel,
  balanceLabel,
}) {
  const name = customerName || "there";
  if (depositLabel && balanceLabel) {
    return `Hi ${name}, a reminder that invoice #${docNumber} still has ${balanceLabel} due after a ${depositLabel} deposit. The total is ${amountLabel}: ${shareUrl}. Thank you, ${businessName}`;
  }
  return `Hi ${name}, a reminder that invoice #${docNumber} for ${amountLabel} is still open: ${shareUrl}. Thank you, ${businessName}`;
}

export function followUpSmsBody({ customerName, businessName, shareUrl, validUntil, timeZone }) {
  const hi = customerName ? `Hi ${customerName}` : "Hi";
  const diffDays = daysUntilValidUntil(validUntil, new Date(), timeZone);
  if (diffDays != null) {
    const pretty = formatValidUntil(validUntil);
    if (diffDays < 0) {
      return `${hi}, the estimate from ${businessName} was valid until ${pretty}. Let me know if you still want to go ahead: ${shareUrl}`;
    }
    if (diffDays <= 2) {
      return `${hi}, a reminder that the estimate from ${businessName} is valid until ${pretty}. Happy to answer any questions: ${shareUrl}`;
    }
  }
  return `${hi}, just checking in on the estimate from ${businessName}. Let me know if you have any questions: ${shareUrl}`;
}

export function validUntilField(value) {
  const raw = String(value || "");
  const iso = isoDateParts(raw) ? raw.trim() : "";
  const legacy = raw && !iso ? raw : "";
  return `${legacy ? `<p class="page-lead">Current value: ${escapeHtml(legacy)}</p>` : ""}
        <input id="valid_until" name="valid_until" type="date" value="${escapeHtml(iso)}"${legacy ? ` data-legacy-valid-until="${escapeHtml(legacy)}"` : ""}>`;
}

export function buildSmsHref(contact, bodyText) {
  const digits = String(contact || "").replace(/[^\d+]/g, "");
  const phone = digits.length >= 7 ? digits : "";
  return `sms:${encodeURIComponent(phone)}?&body=${encodeURIComponent(bodyText)}`;
}

export function buildMailtoHref(email, subject, bodyText) {
  const to = String(email || "").trim();
  const safeTo = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(to) ? encodeURIComponent(to).replace(/%40/g, "@") : "";
  return `mailto:${safeTo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
}

// Ready-to-send message for text or email. shareUrl may be relative; the browser
// script turns relative /e/ links into the full address.
export function estimateSendMessage({ customerName, businessName, docNumber, jobSite, totalLabel, shareUrl }) {
  const lines = [
    `Hi${customerName ? " " + customerName : ""}, here is estimate #${docNumber} from ${businessName}.`,
  ];
  if (jobSite) lines.push(`Job site: ${jobSite}`);
  lines.push(`Total: ${totalLabel}`);
  lines.push(`Review and approve it here: ${shareUrl}`);
  return lines.join("\n");
}

function head(title, { robots = "", canonicalPath = "" } = {}) {
  const fullTitle = title ? `${title} · ${APP_NAME}` : APP_NAME;
  const canonical = canonicalPath ? `${canonicalBaseUrl()}${canonicalPath}` : "";
  return `<meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#102820">
  ${robots ? `<meta name="robots" content="${escapeHtml(robots)}">` : ""}
  ${canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:type" content="website">` : ""}
  <title>${escapeHtml(fullTitle)}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="KovaQuote">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles.css">`;
}

export function marketingFooter() {
  return `<footer class="mkt-footer"><div class="mkt-inner mkt-footer-row">
    <span>${escapeHtml(APP_NAME)} · Estimates and invoices</span>
    <nav aria-label="Legal">
      <a href="/help">Help</a>
      <a href="/pricing">Pricing</a>
      <a href="/terms">Terms</a>
      <a href="/privacy">Privacy</a>
    </nav>
  </div></footer>`;
}

export function layout({ title, user, activeNav = "all", body, narrow = false, robots = "noindex, nofollow" }) {
  const navItem = (href, key, label) =>
    `<a href="${href}" class="${activeNav === key ? "active" : ""}">${escapeHtml(label)}</a>`;

  const sidebar = user
    ? `<aside class="desktop-sidebar">
        <a href="/" class="brand-mark">${brandLockup()}</a>
        <div class="sidebar-cta-stack" style="margin-top:20px;">
          <a href="/estimates/new" class="btn btn-primary btn-full">${icon("plus")}<span>New quote</span></a>
          <a href="/invoices/new" class="btn btn-secondary btn-full">${icon("invoice")}<span>New invoice</span></a>
        </div>
        <nav class="sidebar-nav" aria-label="Workspace">
          ${navItem("/?filter=all", "all", "All work")}
          ${navItem("/?filter=estimates", "estimates", "Quotes")}
          ${navItem("/?filter=invoices", "invoices", "Invoices")}
          ${navItem("/unpaid", "unpaid", "Unpaid")}
          ${navItem("/clients", "clients", "Clients")}
          ${navItem("/services", "services", "Saved services")}
          <div class="sidebar-divider"></div>
          ${navItem("/help", "help", "How it works")}
          ${navItem("/pricing", "pricing", "Pricing")}
          ${navItem("/settings", "settings", "Settings")}
        </nav>
        <div class="sidebar-footer">
          <a href="/api/export.csv">${icon("download", "icon icon-sm")}<span>Export CSV</span></a>
        </div>
      </aside>`
    : "";

  const mobileSubNav = user
    ? `<nav class="mobile-subnav no-print" aria-label="Workspace sections">
        ${navItem("/?filter=all", "all", "Work")}
        ${navItem("/?filter=estimates", "estimates", "Quotes")}
        ${navItem("/?filter=invoices", "invoices", "Invoices")}
        ${navItem("/unpaid", "unpaid", "Unpaid")}
        ${navItem("/clients", "clients", "Clients")}
        ${navItem("/services", "services", "Services")}
      </nav>`
    : "";

  const mobileHeader = user
    ? `<header class="mobile-header no-print">
        <a href="/" class="brand-mark">${brandLockup()}</a>
        <nav class="top-nav" aria-label="Main">
          <a href="/help">Guide</a>
          <a href="/settings">Settings</a>
        </nav>
      </header>${mobileSubNav}`
    : `<header class="mobile-header">
        <a href="/welcome" class="brand-mark">${brandLockup()}</a>
        <nav class="top-nav" aria-label="Main">
          <a href="/help">Help</a>
          <a href="/pricing">Pricing</a>
          <a href="/login">Log in</a>
        </nav>
      </header>`;

  return `<!doctype html>
<html lang="en">
<head>
  ${head(title, { robots })}
</head>
<body>
  <div class="app-shell ${user ? "authed" : ""}">
    ${sidebar}
    <div>
      ${mobileHeader}
      <main class="main-container ${narrow ? "narrow" : ""}">
        ${body}
      </main>
    </div>
  </div>
  <script src="/app.js" defer></script>
  <script src="/analytics.js" defer></script>
</body>
</html>`;
}

export function publicLayout({ title, body, robots = "noindex, nofollow" }) {
  return `<!doctype html>
<html lang="en">
<head>
  ${head(title, { robots })}
  <meta name="referrer" content="no-referrer">
</head>
<body>
  <main class="public-shell">
    <div class="public-wrap">
      <a href="/welcome" class="brand-mark public-brand">${brandLockup()}</a>
      ${body}
    </div>
  </main>
  <script src="/app.js" defer></script>
  <script src="/analytics.js" defer></script>
</body>
</html>`;
}

export function marketingShell({ title, body, extraClass = "", robots = "", canonicalPath = "/" }) {
  return `<!doctype html>
<html lang="en">
<head>
  ${head(title, { robots, canonicalPath })}
</head>
<body class="mkt-page ${extraClass}">
  ${body}
  <script src="/app.js" defer></script>
  <script src="/analytics.js" defer></script>
</body>
</html>`;
}

export function invoiceDisplayNumber(invoice) {
  const n = invoice?.doc_number ?? "";
  if (invoice?.invoice_kind === "deposit") return String(n) + "-DEP";
  if (invoice?.invoice_kind === "balance") return String(n) + "-BAL";
  return String(n);
}

export function invoiceKindBadge(invoice) {
  if (invoice?.invoice_kind === "deposit") return '<span class="status-pill">Deposit</span>';
  if (invoice?.invoice_kind === "balance") return '<span class="status-pill">Balance</span>';
  return "";
}
