import { logoImg } from "../lib/logo.js";
import {
  renderClientPicker,
  renderInvoiceStageBar,
  renderOnboardingChecklist,
  renderQuoteStageBar,
} from "./uxPages.js";
import {
  APP_NAME,
  FREE_ESTIMATE_LIMIT,
  FREE_PLAN_SHORT,
  FREE_PLAN_TRY,
  PRICING_OFFER,
  PLAN_MONTHLY_PERIOD,
  PLAN_MONTHLY_PRICE,
  PLAN_YEARLY_PERIOD,
  PLAN_YEARLY_PRICE,
  monthlyPriceLabel,
  yearlyPriceLabel,
} from "../lib/config.js";
import { BUSINESS_TIME_ZONES, estimateApprovalOpen, expiryTimeZone, normalizeTimeZone, validUntilHasPassed, validUntilZoneNote } from "../lib/dates.js";
import { formatCents, formatCentsPlain, formatQuantityLabel, formatTaxPercent } from "../lib/money.js";
import {
  getEffectivePaymentItems,
  hasPaymentMethods,
  PAYMENT_METHOD_PRESETS,
  paymentMethodsFromUser,
  payLinksText,
  safePaymentHref,
} from "../lib/payments.js";
import { renderQrSvg } from "../lib/qr.js";
import { buildSendPayloads, MESSAGE_PLACEHOLDERS, parseMessageSettings, renderCustomerMessage } from "../lib/messages.js";
import { ESTIMATE_STATUSES, invoiceBalanceCents } from "../lib/store.js";
import {
  DEFAULT_ACKNOWLEDGMENT_TEXT,
  formatDeltaCents,
  formatDiffItemSummary,
  parseBoolFlag,
} from "../lib/revisions.js";
import { escapeHtml } from "../lib/security.js";
import {
  approvalRecordLine,
  businessDisplayTimeZone,
  brandLockup,
  buildMailtoHref,
  buildSmsHref,
  estimateSendMessage,
  followUpSmsBody,
  formatShortDate,
  formatApprovalStamp,
  formatValidUntil,
  invoiceDisplayNumber,
  invoiceKindBadge,
  icon,
  invoiceReminderSmsBody,
  invoiceSentAgoLabel,
  layout,
  marketingFooter,
  marketingShell,
  publicLayout,
  sentAgoLabel,
  STATUS_LABELS,
  statusPill,
  validUntilField,
} from "./html.js";

function upgradeControls({ user, billingReady, plan }) {
  if (!billingReady) return `<p class="price-checkout-note">Checkout is not connected yet.</p>`;
  if (!user) return `<a class="btn btn-primary btn-full" href="/login">Log in to upgrade</a>`;
  if (user.plan === plan) return `<p class="price-checkout-note">This is your current plan.</p>`;
  return `<form method="POST" action="/billing/checkout"><input type="hidden" name="plan" value="${plan}"><button class="btn btn-primary btn-full" type="submit">Upgrade to ${plan === "yearly" ? "Yearly" : "Monthly"}</button></form>`;
}

function pricingCards({ ctaHref, user = null, billingReady = false }) {
  return `<div class="price-grid">
    <article class="price-card price-card-free">
      <div class="price-kicker">Free</div>
      <div class="price-amount"><span>$0</span></div>
      <p>${FREE_PLAN_SHORT}. Try the full flow before you pay.</p>
      <a class="btn btn-primary btn-full" href="${ctaHref}">Start free</a>
    </article>
    <article class="price-card">
      <div class="price-kicker">Monthly</div>
      <div class="price-amount"><span>${PLAN_MONTHLY_PRICE}</span><small>${PLAN_MONTHLY_PERIOD}</small></div>
      <p>Unlimited estimates and invoices. Subscription for using KovaQuote. Billed monthly.</p>
      ${upgradeControls({ user, billingReady, plan: "monthly" })}
    </article>
    <article class="price-card">
      <div class="price-kicker">Yearly</div>
      <div class="price-amount"><span>${PLAN_YEARLY_PRICE}</span><small>${PLAN_YEARLY_PERIOD}</small></div>
      <p>Same unlimited workspace. Subscription for using KovaQuote. Billed yearly.</p>
      ${upgradeControls({ user, billingReady, plan: "yearly" })}
    </article>
  </div>`;
}

function productShot({ src, alt, caption, eager = false }) {
  const loading = eager ? 'loading="eager" fetchpriority="high"' : 'loading="eager"';
  return `<figure class="product-shot">
    <div class="phone-frame">
      <img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="390" height="844" decoding="async" ${loading}>
    </div>
    ${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}
  </figure>`;
}

function landingEstimateMock() {
  return `<figure class="phone-mock" aria-label="A KovaQuote estimate on a phone">
    <div class="phone-screen">
      <div class="doc-kicker">KovaQuote · Sample Service Co</div>
      <div class="doc-meta">Estimate #1042 · Sent</div>
      <h2>Service visit</h2>
      <p>Prepared for Jordan Hale</p>
      <div class="doc-line"><div><div class="doc-line-desc">Service visit</div><div class="doc-line-sub num">2 hr × $90.00</div></div><div class="doc-line-amount num">$180.00</div></div>
      <div class="doc-totals"><div class="doc-grand"><span>Total</span><strong class="num">$180.00</strong></div></div>
      <p class="phone-mock-note">The customer approves from this page. No account is needed.</p>
    </div>
    <figcaption>A KovaQuote estimate, ready to approve.</figcaption>
  </figure>`;
}

export function renderLandingPage({ user, billingReady = false }) {
  const ctaHref = user ? "/" : "/signup";
  const ctaLabel = user ? "Open workspace" : "Start free";
  const body = `
  <div class="mkt-nav-wrap">
    <header class="mkt-nav">
      <a href="/welcome" class="brand-mark">${brandLockup()}</a>
      <nav class="mkt-nav-links" aria-label="Main">
        <a href="/help">Help</a>
        <a href="/pricing">Pricing</a>
        <a class="mkt-login" href="${user ? "/" : "/login"}">${user ? "Workspace" : "Log in"}</a>
        <a class="btn btn-primary btn-sm" href="${ctaHref}">${ctaLabel}</a>
      </nav>
    </header>
  </div>

  <section class="mkt-hero">
    <div class="mkt-inner hero-grid">
      <div class="hero-copy">
        <div class="eyebrow">For solo and small service businesses</div>
        <h1>Estimates and invoices.<br><em>Nothing else.</em></h1>
        <p class="mkt-hero-sub">Write an estimate, send the link, and let the customer approve with no account. One tap turns it into an invoice. Your customer pays you directly. You mark the invoice paid.</p>
        <div class="mkt-hero-actions">
          <a href="${ctaHref}" class="btn btn-primary">${ctaLabel}</a>
          <a href="/pricing" class="text-link-btn">See pricing</a>
        </div>
        <p class="hero-free-note">${PRICING_OFFER}</p>
      </div>
      <div class="hero-visuals">
        ${productShot({
          src: "/screens/estimate.png",
          alt: "KovaQuote estimate screen on a phone",
          caption: "A real estimate screen, ready to send.",
          eager: true,
        })}
      </div>
    </div>
  </section>

  <section id="flow" class="mkt-band">
    <div class="mkt-inner">
      <h2>Three steps.</h2>
      <ol class="mkt-steps mkt-steps-simple">
        <li><strong>Write the estimate.</strong> Add the customer, the work, and the price.</li>
        <li><strong>Send the link.</strong> Your customer approves, asks for changes, or declines. No account.</li>
        <li><strong>Invoice and mark paid.</strong> The invoice shows how they can pay you. You mark it paid when the money arrives.</li>
      </ol>
      <p class="mkt-section-sub">For cleaners, landscapers, handymen, painters, photographers, tutors, repair shops, and other service businesses. KovaQuote does not process customer payments.</p>
    </div>
  </section>

  <section class="mkt-band mkt-band-soft">
    <div class="mkt-inner">
      <h2>The screens you actually use.</h2>
      <p class="mkt-section-sub">Write the estimate, send the customer link, approve with no account, then invoice and mark paid.</p>
      <div class="shot-grid">
        ${productShot({ src: "/screens/estimate.png", alt: "Owner estimate preview in KovaQuote", caption: "1. Write & send the estimate" })}
        ${productShot({ src: "/screens/approval.png", alt: "Customer estimate approval page in KovaQuote", caption: "2. Customer approves — no account" })}
        ${productShot({ src: "/screens/invoice.png", alt: "Customer invoice page in KovaQuote", caption: "3. Invoice & get paid directly" })}
      </div>
    </div>
  </section>

  <section class="mkt-band">
    <div class="mkt-inner">
      <h2>Start free. Upgrade when you need more estimates.</h2>
      <p class="mkt-section-sub">${PRICING_OFFER}</p>
      ${pricingCards({ ctaHref, user, billingReady })}
    </div>
  </section>
  ${marketingFooter()}`;
  return marketingShell({ title: "Estimates and invoices, nothing else", body, canonicalPath: "/welcome" });
}

export function renderPricingPage({ user, billingReady = false, notice = "" }) {
  const body = `
    <div class="page-head">
      <a href="${user ? "/" : "/welcome"}" class="back-link">${icon("arrowLeft", "icon icon-sm")} Back</a>
      <h1>Pricing</h1>
      <p class="page-lead">${PRICING_OFFER}</p>
    <p class="pay-note">Your customer pays you directly. You mark the invoice paid. KovaQuote does not process customer payments and does not collect cards.</p>
    ${notice ? `<div class="banner banner-amber">${escapeHtml(notice)}</div>` : ""}
    </div>
    ${pricingCards({ ctaHref: user ? "/" : "/signup", user, billingReady })}
    <section class="card" style="margin-top:22px;">
      <h2 class="card-title">What you get</h2>
      <ul class="check-list">
        <li>Phone-first estimates and 1-tap invoices</li>
        <li>Share links you send from your own texting app</li>
        <li>No-login customer approval, change requests, and decline</li>
        <li>Autosave while you type</li>
        <li>CSV export and print or save PDF</li>
        <li>Plain-English help</li>
      </ul>
      <p class="page-lead">${billingReady ? "Upgrade with Monthly or Yearly. Customer payments stay between you and your customer." : `Checkout is not connected yet. You can start free now. ${FREE_PLAN_SHORT}. Customer payments stay between you and your customer.`}</p>
    </section>`;
  return user
    ? layout({ title: "Pricing", user, activeNav: "pricing", body, narrow: true })
    : marketingShell({
        title: "Pricing",
        canonicalPath: "/pricing",
        body: `<div class="mkt-nav-wrap"><header class="mkt-nav"><a href="/welcome" class="brand-mark">${brandLockup()}</a><nav class="mkt-nav-links"><a href="/help">Help</a><a href="/welcome">Home</a><a href="/login">Log in</a><a class="btn btn-primary btn-sm" href="/signup">Start free</a></nav></header></div><main class="main-container narrow">${body}</main>${marketingFooter()}`,
      });
}

export function renderHelpPage({ user }) {
  const body = `
    <div class="page-head">
      <h1>Help</h1>
      <p class="page-lead">${escapeHtml(APP_NAME)} is for writing estimates and invoices for many kinds of solo and small service businesses. Write an estimate, send your customer the link, and they approve with no account. Approved estimates become invoices in one tap, and your list shows what is accepted, unpaid, and paid.</p>
    </div>
    <ol class="help-steps">
      <li><h2>Write the estimate</h2><p>Tap New estimate. Add the customer, the work, quantities, units, and prices. Saved prices live in Settings.</p></li>
      <li><h2>Send the link</h2><p>Tap Send by text to open your own texting app with the message and link filled in. After it is sent, Follow up by text opens the same app with a short reminder. ${escapeHtml(APP_NAME)} does not send texts or emails for you.</p></li>
      <li><h2>Customer approves</h2><p>They open the link with no account. They can approve, request changes, decline, or print / save PDF.</p></li>
      <li><h2>Turn it into an invoice</h2><p>After approval, one tap copies every line onto an invoice. The invoice shows your payment instructions. The default is check, cash, or bank transfer. Optional payment methods from Settings appear only when you fill them in.</p></li>
      <li><h2>Customer pays you directly</h2><p>Your customer pays you directly. KovaQuote does not process that payment and does not collect a card or bank details.</p></li>
      <li><h2>Mark it paid</h2><p>When the money arrives, tap Mark paid. An invoice stays unpaid until you mark it. The Unpaid list shows open invoices oldest first. Remind by text opens your own messaging app. ${escapeHtml(APP_NAME)} does not send the text. Paid plans for using KovaQuote are separate from these invoice payments.</p></li>
    </ol>
    <section class="card">
      <h2 class="card-title">Free plan</h2>
      <p>${FREE_PLAN_SHORT}. Monthly is ${monthlyPriceLabel()}. Yearly is ${yearlyPriceLabel()}. Checkout is not connected yet. If you reach the free limit, the app will say so and point you to Monthly and Yearly.</p>
    </section>
    <section class="card">
      <h2 class="card-title">Forgot your password</h2>
      <p>KovaQuote does not send email. Use the recovery code shown at signup, or a new code created in Settings while you are signed in. Keep that code somewhere safe. After a reset, a new code is shown once.</p>
    </section>`;
  return user
    ? layout({ title: "Help", user, activeNav: "help", body, narrow: true })
    : marketingShell({
        title: "Help",
        canonicalPath: "/help",
        body: `<div class="mkt-nav-wrap"><header class="mkt-nav"><a href="/welcome" class="brand-mark">${brandLockup()}</a><nav class="mkt-nav-links"><a href="/pricing">Pricing</a><a href="/login">Log in</a><a class="btn btn-primary btn-sm" href="/signup">Start free</a></nav></header></div><main class="main-container narrow">${body}</main>${marketingFooter()}`,
      });
}

export function renderAuthPage({ mode, error, notice, values = {}, resetLink = "", recoveryCode = "" }) {
  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";
  const isReset = mode === "reset";
  const isRecoveryDone = mode === "recovery-done";
  const title = isSignup
    ? "Create account"
    : isForgot
      ? "Reset password"
      : isReset
        ? "Choose a new password"
        : isRecoveryDone
          ? "Save your recovery code"
          : "Log in";
  const sourceFields = isSignup
    ? `<input type="hidden" name="utm_source" value="${escapeHtml(values.utm_source || "")}" data-source-field="utm_source">
        <input type="hidden" name="utm_medium" value="${escapeHtml(values.utm_medium || "")}" data-source-field="utm_medium">
        <input type="hidden" name="utm_campaign" value="${escapeHtml(values.utm_campaign || "")}" data-source-field="utm_campaign">
        <input type="hidden" name="referrer_host" value="${escapeHtml(values.referrer_host || "")}" data-source-field="referrer_host">
        <input type="hidden" name="landing_path" value="${escapeHtml(values.landing_path || "")}" data-source-field="landing_path">
        <input type="hidden" name="internal_source" value="${escapeHtml(values.internal_source || "")}" data-source-field="internal_source">
        <input type="hidden" name="internal_steps" value="${escapeHtml(values.internal_steps || "")}" data-source-field="internal_steps">
        <input type="hidden" name="kq_sid" value="" data-source-field="kq_sid">
        <input type="hidden" name="ref" value="" data-source-field="ref">
        <input type="hidden" name="generator_draft" value="" data-generator-draft-field>`
    : "";
  const body = `
    <div class="auth-card card">
      <h1>${title}</h1>
      ${isSignup ? `<p class="page-lead">${FREE_PLAN_TRY}.</p>` : ""}
      ${isForgot ? `<p class="page-lead">KovaQuote does not send email. Enter the recovery code from signup or Settings, then choose a new password.</p>` : ""}
      ${error ? `<div class="banner banner-red">${escapeHtml(error)}</div>` : ""}
      ${notice ? `<div class="banner banner-green">${escapeHtml(notice)}</div>` : ""}
      ${resetLink ? `<div class="banner banner-green">Development reset link: <a href="${escapeHtml(resetLink)}">${escapeHtml(resetLink)}</a></div>` : ""}
      ${
        recoveryCode
          ? `<div class="recovery-code-box"><p>Save this recovery code now. It is shown once. You will need it if you forget your password. KovaQuote cannot email it to you.</p><p class="recovery-code num">${escapeHtml(recoveryCode)}</p></div>`
          : ""
      }
      ${
        isRecoveryDone
          ? `<p class="center-note"><a class="btn btn-primary btn-full" href="/login">Continue to log in</a></p>`
          : `<form method="POST" action="${isSignup ? "/signup" : isForgot ? "/forgot" : isReset ? "/reset" : "/login"}">
        ${sourceFields}
        ${!isSignup && !isForgot && !isReset && values.next ? `<input type="hidden" name="next" value="${escapeHtml(values.next)}">` : ""}
        ${
          isSignup
            ? `<div class="field"><label for="business_name">Business name</label><input id="business_name" name="business_name" required maxlength="120" value="${escapeHtml(values.business_name || "")}"></div>`
            : ""
        }
        ${
          isReset
            ? `<input type="hidden" name="token" value="${escapeHtml(values.token || "")}">`
            : `<div class="field"><label for="email">Email</label><input id="email" name="email" type="email" required maxlength="254" value="${escapeHtml(values.email || "")}" autocomplete="username"></div>`
        }
        ${
          isForgot
            ? `<div class="field"><label for="recovery_code">Recovery code</label><input id="recovery_code" name="recovery_code" required maxlength="32" autocomplete="one-time-code" value="${escapeHtml(values.recovery_code || "")}"></div>`
            : ""
        }
        <div class="field"><label for="password">${isForgot || isReset ? "New password" : "Password"}</label><input id="password" name="password" type="password" required minlength="8" maxlength="128" autocomplete="${isSignup || isForgot || isReset ? "new-password" : "current-password"}"></div>
        <button type="submit" class="btn btn-primary btn-full">${isSignup ? "Create account" : isForgot ? "Save new password" : isReset ? "Save password" : "Log in"}</button>
      </form>`
      }
      <p class="center-note">
        ${
          isSignup
            ? 'Already have an account? <a href="/login"><strong>Log in</strong></a>'
            : isForgot || isReset
              ? '<a href="/login"><strong>Back to log in</strong></a>'
              : 'New here? <a href="/signup"><strong>Start free</strong></a> · <a href="/forgot">Forgot password?</a>'
        }
      </p>
    </div>`;
  return publicLayout({ title, body });
}

function usageBanner(usage) {
  if (!usage || usage.limit == null) return "";
  if (usage.atLimit) {
    return `<div class="banner banner-red usage-upgrade-banner" role="status"><span>You have used all ${usage.limit} free estimates this month. Upgrade for unlimited estimates (${monthlyPriceLabel()} or ${yearlyPriceLabel()}).</span> <a href="/pricing" class="btn btn-primary btn-sm" data-track="cta_upgrade">Upgrade plan</a></div>`;
  }
  if (usage.remaining === 1) {
    return `<div class="banner banner-amber usage-upgrade-banner" role="status"><span>Free plan · ${usage.used} of ${usage.limit} estimates used this month (1 left).</span> <a href="/pricing" class="link-underlined" data-track="cta_upgrade"><strong>Upgrade for unlimited (${monthlyPriceLabel()} or ${yearlyPriceLabel()})</strong></a></div>`;
  }
  return `<div class="usage-chip">Free plan · ${usage.used} of ${usage.limit} estimates used this month</div>`;
}

export const WORKSPACE_SORTS = [
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["number_desc", "Number (high to low)"],
  ["number_asc", "Number (low to high)"],
  ["customer_asc", "Customer name (A to Z)"],
  ["customer_desc", "Customer name (Z to A)"],
  ["title_asc", "Job title (A to Z)"],
  ["title_desc", "Job title (Z to A)"],
  ["amount_desc", "Amount (high to low)"],
  ["amount_asc", "Amount (low to high)"],
  ["stage", "Stage"],
];

const STAGE_ORDER = ["draft", "sent", "changes_requested", "accepted", "declined", "invoiced", "unpaid", "paid"];

export function normalizeWorkspaceSort(value) {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "";
  return WORKSPACE_SORTS.some(([k]) => k === key) ? key : "newest";
}

function textCompare(a, b) {
  return String(a || "").trim().localeCompare(String(b || "").trim(), "en", { sensitivity: "base", numeric: true });
}

function timeValue(row) {
  const t = new Date(row.updated_at || row.created_at || 0).getTime();
  return Number.isNaN(t) ? 0 : t;
}

// Numeric compare on the document number, so #10 sorts after #2.
function numberValue(row) {
  const n = Number(String(row.doc_number ?? "").replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function sortWorkspaceRows(rows, sort) {
  const key = normalizeWorkspaceSort(sort);
  const tie = (a, b) => numberValue(b) - numberValue(a) || b.id - a.id;
  const cmp = {
    newest: (a, b) => timeValue(b) - timeValue(a) || tie(a, b),
    oldest: (a, b) => timeValue(a) - timeValue(b) || numberValue(a) - numberValue(b) || a.id - b.id,
    number_desc: (a, b) => numberValue(b) - numberValue(a) || b.id - a.id,
    number_asc: (a, b) => numberValue(a) - numberValue(b) || a.id - b.id,
    customer_asc: (a, b) => textCompare(a.customer_name, b.customer_name) || tie(a, b),
    customer_desc: (a, b) => textCompare(b.customer_name, a.customer_name) || tie(a, b),
    title_asc: (a, b) => textCompare(a.sort_title ?? a.job_title, b.sort_title ?? b.job_title) || tie(a, b),
    title_desc: (a, b) => textCompare(b.sort_title ?? b.job_title, a.sort_title ?? a.job_title) || tie(a, b),
    amount_desc: (a, b) => (b.total_cents || 0) - (a.total_cents || 0) || tie(a, b),
    amount_asc: (a, b) => (a.total_cents || 0) - (b.total_cents || 0) || tie(a, b),
    stage: (a, b) => STAGE_ORDER.indexOf(a.status) - STAGE_ORDER.indexOf(b.status) || tie(a, b),
  }[key];
  return [...rows].sort(cmp);
}

function workspaceHref(basePath, filter, sort) {
  const params = new URLSearchParams();
  if (filter && filter !== "all") params.set("filter", filter);
  if (sort && sort !== "newest") params.set("sort", sort);
  const q = params.toString();
  return basePath + (q ? "?" + q : "");
}

export function renderHomePage({ user, records, filter = "all", usage, sort = "newest", notice = "", basePath = "/", onboarding = null, query = "" }) {
  sort = normalizeWorkspaceSort(sort);
  const invoicedEstimateIds = new Set(records.invoices.map((inv) => inv.estimate_id).filter((id) => id != null));
  const activeEstimates = records.estimates.filter((e) => !e.invoice_id && !invoicedEstimateIds.has(e.id));
  const rows = [];
  if (filter === "all") {
    for (const e of activeEstimates) {
      rows.push({
        kind: "estimate",
        id: e.id,
        doc_number: e.doc_number,
        sort_title: e.job_title || "",
        customer_name: e.customer_name || "Untitled customer",
        job_title: e.job_title || `Estimate #${e.doc_number}`,
        status: e.status,
        total_cents: e.total_cents,
        share_token: e.share_token,
        invoice_id: e.invoice_id,
        updated_at: e.updated_at,
        href: e.status === "draft" ? `/estimates/${e.id}/edit` : `/estimates/${e.id}`,
      });
    }
    for (const inv of records.invoices) {
      const paid = inv.status === "paid" && inv.paid_at;
      rows.push({
        kind: "invoice",
        id: inv.id,
        doc_number: invoiceDisplayNumber(inv),
        invoice_kind: inv.invoice_kind || "full",
        sort_title: inv.job_title || "",
        customer_name: inv.customer_name || "Untitled customer",
        job_title: inv.job_title || `Invoice #${invoiceDisplayNumber(inv)}`,
        status: paid ? "paid" : "unpaid",
        total_cents: inv.total_cents,
        deposit_cents: inv.deposit_cents,
        share_token: inv.share_token,
        updated_at: inv.updated_at,
        href: `/invoices/${inv.id}`,
      });
    }
  } else if (filter === "estimates") {
    for (const e of records.estimates) {
      rows.push({
        kind: "estimate",
        id: e.id,
        doc_number: e.doc_number,
        sort_title: e.job_title || "",
        customer_name: e.customer_name || "Untitled customer",
        job_title: e.job_title || `Estimate #${e.doc_number}`,
        status: e.status,
        total_cents: e.total_cents,
        share_token: e.share_token,
        invoice_id: e.invoice_id,
        updated_at: e.updated_at,
        href: e.status === "draft" ? `/estimates/${e.id}/edit` : `/estimates/${e.id}`,
      });
    }
  } else {
    for (const inv of records.invoices) {
      const paid = inv.status === "paid" && inv.paid_at;
      rows.push({
        kind: "invoice",
        id: inv.id,
        doc_number: invoiceDisplayNumber(inv),
        invoice_kind: inv.invoice_kind || "full",
        sort_title: inv.job_title || "",
        customer_name: inv.customer_name || "Untitled customer",
        job_title: inv.job_title || `Invoice #${invoiceDisplayNumber(inv)}`,
        status: paid ? "paid" : "unpaid",
        total_cents: inv.total_cents,
        deposit_cents: inv.deposit_cents,
        updated_at: inv.updated_at,
        href: `/invoices/${inv.id}`,
      });
    }
  }
  const sortedRows = sortWorkspaceRows(rows, sort);
  rows.length = 0;
  rows.push(...sortedRows);
  const totalAll = activeEstimates.length + records.invoices.length;

  function nextAction(row) {
    if (row.kind === "estimate") {
      if (row.status === "accepted") {
        return `<form method="POST" action="/estimates/${row.id}/convert"><button type="submit" class="copper-action">Turn into invoice ${icon("arrowRight", "icon icon-sm")}</button></form>`;
      }
      if (row.status === "sent") {
        return `<button type="button" class="copper-action" data-copy-link="/e/${escapeHtml(row.share_token)}">${icon("copy", "icon icon-sm")}<span>Copy link</span></button>`;
      }
      if (row.status === "changes_requested") {
        return `<a href="/estimates/${row.id}" class="copper-action">Review note</a>`;
      }
      if (row.status === "declined") {
        return `<a href="/estimates/${row.id}" class="copper-action">Review decline</a>`;
      }
      if (row.status === "invoiced" && row.invoice_id) {
        return `<a href="/invoices/${row.invoice_id}" class="copper-action">View invoice</a>`;
      }
      return `<a href="/estimates/${row.id}/edit" class="copper-action">Continue draft</a>`;
    }
    if (row.status === "unpaid") {
      return `<form method="POST" action="/invoices/${row.id}/mark-paid"><button type="submit" class="copper-action">${icon("check", "icon icon-sm")}<span>Mark paid</span></button></form>`;
    }
    return `<a href="/invoices/${row.id}" class="copper-action">View receipt</a>`;
  }

  const q = String(query || "").trim().toLowerCase();
  if (q) {
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      const hay = [row.customer_name, row.job_title, row.doc_number, row.status, row.kind, row.invoice_kind].join(" ").toLowerCase();
      if (!hay.includes(q)) rows.splice(i, 1);
    }
  }
  const searchForm = `<form method="GET" action="${escapeHtml(basePath)}" class="search-bar" role="search">
    ${filter && filter !== "all" ? `<input type="hidden" name="filter" value="${escapeHtml(filter)}">` : ""}
    <label class="sr-only" for="workspace_q">Search</label>
    <input id="workspace_q" type="search" name="q" value="${escapeHtml(query || "")}" placeholder="Search client, job, number, or status" data-list-search>
    <button class="btn btn-secondary" type="submit">Search</button>
  </form>`;

  const searchMiss = Boolean(q) && rows.length === 0;
  const emptyTitle = searchMiss
    ? (filter === "invoices" ? "No matching invoices found" : filter === "estimates" ? "No matching quotes found" : "No matching jobs found")
    : filter === "invoices"
      ? "No invoices yet"
      : filter === "estimates"
        ? "No quotes yet"
        : "Start with your first quote or invoice";
  const emptyLead =
    filter === "invoices"
      ? "Convert any approved quote into an invoice in one tap, or create a standalone invoice right now. Your customer pays you directly with a 0% invoice cut."
      : "Write a quote on your phone, send your client the link, and let them e-sign with no account. Approved quotes turn into invoices in one tap.";
  const emptyCta =
    filter === "invoices"
      ? `<a href="/invoices/new" class="btn btn-primary">${icon("plus")}<span>New standalone invoice</span></a>`
      : `<div class="action-row-inline" style="justify-content:center;flex-wrap:wrap;"><a href="/estimates/new" class="btn btn-primary">${icon("plus")}<span>New quote</span></a><a href="/invoices/new" class="btn btn-secondary">${icon("invoice")}<span>New invoice</span></a></div>`;

  const list =
    rows.length === 0
      ? `<div class="card empty-state">
          <h2>${emptyTitle}</h2>
          ${searchMiss ? `<p><a href="${escapeHtml(basePath)}${filter && filter !== "all" ? `?filter=${escapeHtml(filter)}` : ""}">Clear search</a></p>` : `<p class="page-lead">${emptyLead}</p>${emptyCta}`}
        </div>`
      : `<div class="record-list">${rows
          .map(
            (r) => {
              const showBalance = r.kind === "invoice" && r.status === "unpaid" && r.deposit_cents;
              const amount = showBalance ? invoiceBalanceCents(r) : r.total_cents;
              const job = showBalance
                ? `${r.job_title} · Amount due ${formatCents(amount)} · Total ${formatCents(r.total_cents)} · Deposit ${formatCents(r.deposit_cents)} · Balance after deposit ${formatCents(amount)}`
                : r.job_title;
              return `<article class="record-card" data-doc-number="${escapeHtml(String(r.doc_number ?? ""))}" data-kind="${r.kind}">
              <div class="record-top">
                <div class="record-customer"><a href="${r.href}">${escapeHtml(r.customer_name)}</a></div>
                <div class="record-amount num">${formatCents(amount)}</div>
              </div>
              <div class="record-job"><span class="record-number num">${r.kind === "invoice" ? "Invoice" : "Estimate"} #${escapeHtml(String(r.doc_number ?? ""))}</span>${r.kind === "invoice" ? invoiceKindBadge(r) : ""} · ${escapeHtml(job)}</div>
              <div class="record-bottom">${statusPill(r.status)}${nextAction(r)}</div>
            </article>`;
            },
          )
          .join("")}</div>`;

  const body = `
    ${searchForm}
    <div class="workspace-head">
      <div>
        <h1>Estimates & invoices</h1>
        <p class="page-lead">One list of every estimate and invoice: draft, sent, changes requested, accepted, unpaid, and paid.</p>
      </div>
      <div class="workspace-head-meta num"><a href="/unpaid">${records.summary.unpaid_count} unpaid · ${formatCents(records.summary.unpaid_total_cents)}</a></div>
    </div>
    ${notice ? `<div class="banner banner-green" role="status">${escapeHtml(notice)}</div>` : ""}
    <div class="generator-draft-offer" data-generator-draft-dashboard hidden><p>Your quote builder draft is saved on this device.</p><a href="/estimates/new?from=generator">Open your quote builder draft</a></div>
    ${usageBanner(usage)}
    ${renderOnboardingChecklist(onboarding)}
    <div class="filter-bar">
      <a href="${workspaceHref(basePath, "all", sort)}" class="filter-pill ${filter === "all" ? "active" : ""}">All (${totalAll})</a>
      <a href="${workspaceHref(basePath, "estimates", sort)}" class="filter-pill ${filter === "estimates" ? "active" : ""}">Estimates</a>
      <a href="${workspaceHref(basePath, "invoices", sort)}" class="filter-pill ${filter === "invoices" ? "active" : ""}">Invoices</a>
      <a href="/unpaid" class="filter-pill">Unpaid</a>
      <form method="GET" action="${basePath}" class="sort-form">
        ${filter !== "all" ? `<input type="hidden" name="filter" value="${escapeHtml(filter)}">` : ""}
        <label for="workspace-sort">Sort</label>
        <select id="workspace-sort" name="sort" data-autosubmit>
          ${WORKSPACE_SORTS.map(([k, label]) => `<option value="${k}"${k === sort ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}
        </select>
        <button type="submit" class="btn btn-secondary btn-sm sort-apply">Apply</button>
      </form>
    </div>
    <div class="mobile-new-row">
      <a href="/estimates/new" class="btn btn-primary mobile-new">${icon("plus")}<span>New quote</span></a>
      <a href="/invoices/new" class="btn btn-secondary mobile-new">${icon("invoice")}<span>New invoice</span></a>
    </div>
    ${list}`;
  return layout({ title: "Workspace", user, activeNav: filter === "all" ? "all" : filter, body });
}

function lineEditor(items) {
  const rows = (items && items.length ? items : [{ description: "", qty: "1", unit: "", price: "" }])
    .map((it, idx) => {
      const qty = it.raw ? it.qty : it.qty_thousandths != null ? String(it.qty_thousandths / 1000) : it.qty || "1";
      const unit = it.raw ? it.unit : it.unit || "";
      const price = it.raw ? it.price : it.unit_price_cents ? formatCentsPlain(it.unit_price_cents) : it.price || "";
      return `<div class="line-row" data-line>
        <div class="line-desc-row">
          <input type="text" name="item_description" data-field="description" maxlength="200" placeholder="Work or material" value="${escapeHtml(it.description || "")}" aria-label="Item ${idx + 1} description">
          <button type="button" class="line-remove-btn" data-remove-line aria-label="Remove line">&times;</button>
        </div>
        <div class="qty-unit-price">
          <input type="text" name="item_qty" data-field="qty" inputmode="decimal" value="${escapeHtml(qty)}" aria-label="Item ${idx + 1} quantity">
          <input type="text" name="item_unit" data-field="unit" maxlength="24" placeholder="hr, sq ft, each" value="${escapeHtml(unit)}" aria-label="Item ${idx + 1} unit">
          <input type="text" name="item_price" data-field="price" inputmode="decimal" placeholder="0.00" value="${escapeHtml(price)}" aria-label="Item ${idx + 1} price">
        </div>
      </div>`;
    })
    .join("");
  return rows;
}

const SEND_CHOICES = [
  ["sms", "Text"],
  ["email", "Email"],
  ["both", "Both"],
];

function defaultSendChannel(src) {
  const chosen = String(src.send_via || src.sent_via || "").toLowerCase();
  if (chosen === "sms" || chosen === "email" || chosen === "both") return chosen;
  const phone = String(src.customer_contact || "").replace(/[^\d+]/g, "").length >= 7;
  const email = Boolean(String(src.customer_email || "").trim());
  if (phone && email) return "both";
  if (email && !phone) return "email";
  return "sms";
}

function sendChoicePills(selected, { name = "send_via", attr = "" } = {}) {
  return `<div class="send-choices" role="radiogroup" aria-label="Send via">${SEND_CHOICES.map(
    ([value, label]) =>
      `<label class="send-choice"><input type="radio" name="${name}" value="${value}"${selected === value ? " checked" : ""}${attr}><span>${label}</span></label>`,
  ).join("")}</div>`;
}

export function renderEstimateBuilderPage({ user, estimate, savedItems, clients = [], prefillClient = null, error, submitted, usage }) {
  const wizardDefaults =
    !submitted && !estimate
      ? {
          tax_percent: user?.default_tax_bps ? formatTaxPercent(user.default_tax_bps) : "",
          not_included: user?.default_terms || "",
          payment_instructions: user?.payment_instructions || "",
          valid_until: user?.default_expiry_days
            ? new Date(Date.now() + user.default_expiry_days * 86400000).toISOString().slice(0, 10)
            : "",
        }
      : {};
  const src = submitted || estimate || {
    ...wizardDefaults,
    ...(prefillClient
      ? {
          client_id: prefillClient.id,
          customer_name: prefillClient.name,
          customer_contact: prefillClient.phone,
          customer_email: prefillClient.email,
          job_site: prefillClient.address,
        }
      : {}),
  };
  const items = submitted?.items || estimate?.items || [];
  const isEdit = Boolean(estimate);
  const chips = savedItems
    .map(
      (s) => `<button type="button" class="saved-chip" data-desc="${escapeHtml(s.description)}" data-unit="${escapeHtml(s.unit)}" data-price="${formatCentsPlain(s.unit_price_cents)}">${escapeHtml(s.description)} · ${formatCents(s.unit_price_cents)}${s.unit ? ` / ${escapeHtml(s.unit)}` : ""}</button>`,
    )
    .join("");
  const body = `
    <div class="page-head">
      <a href="/" class="back-link">${icon("arrowLeft", "icon icon-sm")} All work</a>
      <h1>${isEdit ? `Edit estimate #${estimate.doc_number}` : "New estimate"}</h1>
      <p class="page-lead">Autosave is on. Totals are calculated on the server.</p>
      ${
        estimate?.status === "accepted" || estimate?.changed_after_approval
          ? `<div class="banner banner-amber">Mid-job revision — saving changes keeps the exact same customer link. Your previous approval copy stays saved, and the customer can review and approve these updates on the same link.</div>`
          : ""
      }
      ${estimate?.status === "declined" ? `<p class="page-lead">Saving reopens this declined estimate as a draft. Mark it sent again when it is ready.</p>` : ""}
    </div>
    ${usageBanner(usage)}
    ${error ? `<div class="banner banner-red">${escapeHtml(error)}</div>` : ""}
    <form method="POST" action="${isEdit ? `/estimates/${estimate.id}/save` : "/estimates/save"}" data-estimate-form data-estimate-id="${isEdit ? estimate.id : ""}">
      <section class="card">
        ${renderClientPicker(clients, src.client_id)}
        <div class="field"><label for="customer_name">Customer name</label><input id="customer_name" name="customer_name" maxlength="120" value="${escapeHtml(src.customer_name || "")}"></div>
        <div class="field"><label for="customer_contact">Phone number</label><input id="customer_contact" name="customer_contact" type="tel" inputmode="tel" autocomplete="tel" maxlength="120" value="${escapeHtml(src.customer_contact || "")}" placeholder="For sending by text"></div>
        <div class="field"><label for="customer_email">Email</label><input id="customer_email" name="customer_email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" maxlength="200" value="${escapeHtml(src.customer_email || "")}" placeholder="For sending by email"></div>
        <div class="field"><label for="job_site">Job site</label><input id="job_site" name="job_site" maxlength="240" value="${escapeHtml(src.job_site || "")}" placeholder="Address — e.g. 124 Oak St, Austin TX"></div>
        <div class="field"><label for="job_title">Service</label><input id="job_title" name="job_title" maxlength="160" value="${escapeHtml(src.job_title || "")}" placeholder="What the customer is hiring you for"></div>
      </section>
      ${chips ? `<div class="saved-chip-row">${chips}</div>` : ""}
      <section class="card">
        <h2 class="card-title">Line items</h2>
        <div data-lines>${lineEditor(items)}</div>
        <button type="button" class="btn btn-secondary" data-add-line>Add line</button>
      </section>
      <section class="card">
        <div class="field"><label for="notes">Notes for client (optional)</label><textarea id="notes" name="notes" maxlength="1000" placeholder="Schedule details, warranty, or helpful context…">${escapeHtml(src.notes || "")}</textarea></div>
        <div class="field"><label for="not_included">Not included / exclusions</label><textarea id="not_included" name="not_included" maxlength="500">${escapeHtml(src.not_included || "")}</textarea></div>
        <div class="field"><label for="valid_until">Valid until</label>${validUntilField(src.valid_until || "")}</div>
        <div class="field-grid-2">
          <div class="field"><label for="discount">Discount ($)</label><input id="discount" name="discount" inputmode="decimal" placeholder="0.00" value="${escapeHtml(src.discount != null && src.discount !== "" ? src.discount : estimate?.discount_cents ? formatCentsPlain(estimate.discount_cents) : "")}"></div>
          <div class="field"><label for="tax_percent">Tax %</label><input id="tax_percent" name="tax_percent" type="number" step="0.001" min="0" max="50" inputmode="decimal" value="${escapeHtml(src.tax_percent != null ? src.tax_percent : estimate ? formatTaxPercent(estimate.tax_rate_bps) : "")}"></div>
        </div>
        <div class="field"><label for="deposit">Deposit</label><input id="deposit" name="deposit" inputmode="decimal" value="${escapeHtml(depositFieldValue(src, estimate))}"><p class="page-lead">Check your state's rules on deposits.</p></div>
        <div class="field"><label for="payment_instructions">Payment instructions override (optional)</label><textarea id="payment_instructions" name="payment_instructions" maxlength="500" placeholder="Leave blank to use your default payment options from Settings">${escapeHtml(src.payment_instructions || "")}</textarea></div>
        <div class="field esign-toggle-field">
          <input type="hidden" name="esignature_enabled" value="0">
          <label class="toggle-item">
            <input type="checkbox" id="esignature_enabled" name="esignature_enabled" value="1"${
              parseBoolFlag(
                submitted?.esignature_enabled,
                estimate ? estimate.esignature_enabled !== false : user?.esignature_default !== false,
              )
                ? " checked"
                : ""
            }>
            <span>Require customer e-signature &amp; no-charge acknowledgment</span>
          </label>
          <p class="page-lead">When enabled, the customer types their full name (with an optional drawn signature) and confirms they understand the scope, pricing, and that they are not being charged now.</p>
        </div>
      </section>
      <section class="card send-card" data-send-form>
        <h2 class="card-title">Send estimate</h2>
        <p class="send-label">Send via</p>
        ${sendChoicePills(defaultSendChannel(src))}
        <p class="send-error" data-send-error role="alert" hidden></p>
        <div class="btn-stack">
          <button type="submit" name="intent" value="send" class="btn btn-primary btn-full" data-save-send>Save &amp; Send</button>
          <button type="submit" name="intent" value="draft" class="btn btn-secondary btn-full">Save Draft</button>
        </div>
        <p class="page-lead send-note">Save &amp; Send saves the estimate and opens your own text or email app with the message and approval link ready. Save Draft saves without sending.</p>
      </section>
      <div class="bottom-total-bar">
        <div class="bottom-total-top"><span>Estimate total</span><strong id="live-total-display" class="num">${formatCents(estimate?.total_cents || 0)}</strong></div>
        <p class="autosave-status" data-autosave-status>Autosave on</p>
      </div>
    </form>`;
  return layout({ title: isEdit ? "Edit estimate" : "New estimate", user, activeNav: "estimates", body, narrow: true });
}

function renderDocumentLines(items) {
  return `<div class="doc-lines">
    ${items
      .map(
        (it) => `<div class="doc-line">
          <div>
            <div class="doc-line-desc">${escapeHtml(it.description)}</div>
            <div class="doc-line-sub num">${escapeHtml(formatQuantityLabel(it.qty_thousandths, it.unit))} × ${formatCents(it.unit_price_cents)}</div>
          </div>
          <div class="doc-line-amount num">${formatCents(it.line_total_cents)}</div>
        </div>`,
      )
      .join("")}
  </div>`;
}

function timeZoneOptions(user) {
  const confirmed = Boolean(user?.timezone_confirmed);
  const current = confirmed ? normalizeTimeZone(user.timezone) : "";
  const zones = current && !BUSINESS_TIME_ZONES.some(([zone]) => zone === current)
    ? [[current, current], ...BUSINESS_TIME_ZONES]
    : BUSINESS_TIME_ZONES;
  const unset = `<option value=""${confirmed ? "" : " selected"}>Not set</option>`;
  return `${unset}${zones
    .map(([zone, label]) => `<option value="${escapeHtml(zone)}"${zone === current ? " selected" : ""}>${escapeHtml(label)}</option>`)
    .join("")}`;
}

function validUntilLine(value, source) {
  if (!value) return "";
  const expired = validUntilHasPassed(value, new Date(), expiryTimeZone(source));
  return `<p>Valid until: ${escapeHtml(formatValidUntil(value))}. ${escapeHtml(validUntilZoneNote(source, { expired }))}</p>`;
}

function depositFieldValue(src, estimate) {
  if (src.deposit != null && src.deposit !== "") return src.deposit;
  if (estimate?.deposit_cents) return formatCentsPlain(estimate.deposit_cents);
  return "";
}

function depositLines(doc, { invoice = false } = {}) {
  if (!doc?.deposit_cents) return "";
  const balance = Math.max(0, (doc.total_cents || 0) - doc.deposit_cents);
  return `<div class="doc-deposit">
    <div><span>${invoice ? "Deposit" : "Deposit due on acceptance"}</span><span class="num">${formatCents(doc.deposit_cents)}</span></div>
    <div><span>Balance after deposit</span><span class="num">${formatCents(balance)}</span></div>
  </div>`;
}

function approvalBlock(doc, { acceptedHref, historyHrefBase }) {
  const latest = doc.approval_records?.[0];
  const line = latest
    ? approvalRecordLine(latest, businessDisplayTimeZone(doc))
    : doc.approved_at && doc.approved_by_name
      ? approvalRecordLine({ approver_name: doc.approved_by_name, approved_at: doc.approved_at, timezone: "UTC" }, businessDisplayTimeZone(doc))
      : "";
  const history = (doc.approval_records || [])
    .map((record, idx) => {
      const href = `${historyHrefBase}/${record.id}`;
      return `<li><a href="${escapeHtml(href)}">${escapeHtml(approvalRecordLine(record, businessDisplayTimeZone(doc)))}</a>${idx === 0 ? " · latest" : ""}</li>`;
    })
    .join("");
  return `${doc.changed_after_approval ? `<div class="banner banner-amber">Changed after approval</div>` : ""}
    ${line && (doc.status === "accepted" || doc.status === "invoiced" || latest) ? `<p class="approval-line">${escapeHtml(line)}</p>` : ""}
    ${latest ? `<p><a href="${escapeHtml(acceptedHref)}">View accepted version</a></p>` : ""}
    ${history && (doc.approval_records || []).length > 1 ? `<div class="approval-history"><p class="page-lead">Approval record history</p><ul>${history}</ul></div>` : ""}`;
}

function renderChangeDiffCard(diff, { heading = "Changes since last approval", subtext = "" } = {}) {
  if (!diff || !diff.has_changes) return "";
  const addedHtml = (diff.added || [])
    .map(
      (it) => `<li class="diff-row diff-added"><span class="diff-badge diff-badge-add">Added</span><div class="diff-row-body"><strong>${escapeHtml(it.description)}</strong><span class="diff-row-meta num">${escapeHtml(formatDiffItemSummary(it))}</span></div></li>`,
    )
    .join("");
  const removedHtml = (diff.removed || [])
    .map(
      (it) => `<li class="diff-row diff-removed"><span class="diff-badge diff-badge-remove">Removed</span><div class="diff-row-body"><strong>${escapeHtml(it.description)}</strong><span class="diff-row-meta num">${escapeHtml(formatDiffItemSummary(it))}</span></div></li>`,
    )
    .join("");
  const editedHtml = (diff.edited || [])
    .map(
      (ed) => `<li class="diff-row diff-edited"><span class="diff-badge diff-badge-edit">Edited</span><div class="diff-row-body"><strong>${escapeHtml(ed.description)}</strong><span class="diff-row-meta num">${escapeHtml(formatDiffItemSummary(ed.before))} → ${escapeHtml(formatDiffItemSummary(ed.after))}</span></div></li>`,
    )
    .join("");
  const fieldsHtml = (diff.field_changes || [])
    .map(
      (fc) => `<li class="diff-row diff-edited"><span class="diff-badge diff-badge-edit">Updated</span><div class="diff-row-body"><strong>${escapeHtml(fc.label)}</strong><span class="diff-row-meta">${escapeHtml(fc.before || "—")} → ${escapeHtml(fc.after || "—")}</span></div></li>`,
    )
    .join("");
  const deltaClass = diff.delta_cents > 0 ? "diff-delta-up" : diff.delta_cents < 0 ? "diff-delta-down" : "";
  return `<section class="card diff-card" aria-label="${escapeHtml(heading)}">
    <h2 class="card-title">${escapeHtml(heading)}</h2>
    ${subtext ? `<p class="page-lead">${escapeHtml(subtext)}</p>` : ""}
    ${addedHtml || removedHtml || editedHtml || fieldsHtml ? `<ul class="diff-list">${addedHtml}${editedHtml}${removedHtml}${fieldsHtml}</ul>` : ""}
    <div class="diff-totals">
      <div><span>Previous approved total</span><span class="num">${formatCents(diff.previous_total_cents || 0)}</span></div>
      <div><span>Updated total</span><strong class="num">${formatCents(diff.new_total_cents || 0)}</strong></div>
      <div class="diff-net-row"><span>Net change</span><strong class="num ${deltaClass}">${escapeHtml(formatDeltaCents(diff.delta_cents || 0))}</strong></div>
    </div>
  </section>`;
}

function approvalCopiesSection(estimate) {
  const records = estimate.approval_records || [];
  if (!records.length) return "";
  const rows = records
    .map((record, idx) => {
      const typeLabel = record.approval_type === "change_order" ? "Mid-job change approval" : "Initial quote approval";
      const rev = record.revision || 1;
      const totalCents = record.snapshot?.total_cents;
      return `<div class="approval-copy-row">
        <div class="approval-copy-info">
          <div class="approval-copy-title">
            <strong>${escapeHtml(typeLabel)} — Rev ${escapeHtml(String(rev))}</strong>
            ${idx === 0 ? `<span class="approval-chip approval-chip-latest">Latest</span>` : ""}
            ${record.esignature_used ? `<span class="approval-chip approval-chip-signed">E-signed</span>` : ""}
          </div>
          <div class="approval-copy-meta">${escapeHtml(approvalRecordLine(record, businessDisplayTimeZone(estimate)))}${totalCents != null ? ` · <span class="num">${formatCents(totalCents)}</span>` : ""}</div>
        </div>
        <a href="/estimates/${estimate.id}/approvals/${record.id}" class="btn btn-secondary">View / Print proof copy</a>
      </div>`;
    })
    .join("");
  return `<section class="card approval-copies-card" aria-labelledby="approval-copies-title">
    <h2 class="card-title" id="approval-copies-title">Approval copies &amp; signatures</h2>
    <p class="page-lead">Every initial approval and mid-job change approval is saved permanently as its own proof copy.</p>
    <div class="approval-copies-list">${rows}</div>
  </section>`;
}

function totalsBlock(doc, label, { invoice = false } = {}) {
  const deposit = Number(doc?.deposit_cents) || 0;
  const balance = invoiceBalanceCents(doc);
  const unpaidWithDeposit = invoice && deposit > 0 && label === "Amount due";
  return `<div class="doc-totals">
    <div><span>Subtotal</span><span class="num">${formatCents(doc.subtotal_cents)}</span></div>
    ${doc.discount_cents ? `<div><span>Discount</span><span class="num">-${formatCents(doc.discount_cents)}</span></div>` : ""}
    ${doc.tax_cents ? `<div><span>Tax (${escapeHtml(formatTaxPercent(doc.tax_rate_bps))}%)</span><span class="num">${formatCents(doc.tax_cents)}</span></div>` : ""}
    ${
      unpaidWithDeposit
        ? `<div><span>Total</span><span class="num">${formatCents(doc.total_cents)}</span></div>
    <div class="doc-deposit">
      <div><span>Deposit</span><span class="num">${formatCents(deposit)}</span></div>
    </div>
    <div class="doc-grand"><span>Amount due</span><strong class="num">${formatCents(balance)}</strong></div>`
        : `<div class="doc-grand"><span>${escapeHtml(label)}</span><strong class="num">${formatCents(doc.total_cents)}</strong></div>
    ${depositLines(doc, { invoice })}`
    }
  </div>`;
}

function safeHttpsHref(value) {
  try {
    const parsed = new URL(String(value || ""));
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || !parsed.hostname) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function paymentButtonLabel(item) {
  const label = String(item.label || "Pay").trim();
  if (/^pay\b/i.test(label)) return label;
  if (item.type === "venmo" || item.type === "cashapp" || item.type === "paypal") {
    return `Pay with ${label}`;
  }
  return `Open ${label}`;
}

function paymentInstructionsLine(instructions) {
  const text = String(instructions || "").trim();
  if (!text) return "";
  return `<p class="pay-instructions-line"><strong>How to pay:</strong> ${escapeHtml(text)}</p>`;
}

function paymentMethodsBlock(methods) {
  const items = getEffectivePaymentItems(methods);
  if (!items.length) return "";
  const cards = [];
  for (const item of items) {
    const href = safePaymentHref(item.url);
    const qrTarget = item.qr_enabled ? safePaymentHref(item.qr_url) || href : "";
    const note = String(item.instructions || "").trim();
    const copyValue = note || href;
    const qrSvg = qrTarget
      ? renderQrSvg(qrTarget, { label: `Scan to pay with ${item.label}`, className: "pay-qr-svg" })
      : "";
    cards.push(`<div class="pay-method pay-method-card">
      <div class="pay-method-main">
        <div class="pay-method-head">
          <span class="pay-method-label">${escapeHtml(item.label)}</span>
          ${href ? `<a class="btn btn-primary btn-sm pay-method-btn" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(paymentButtonLabel(item))} &rarr;</a>` : ""}
        </div>
        ${note ? `<div class="pay-method-note-row"><span class="pay-method-note">${escapeHtml(note)}</span><button type="button" class="btn btn-secondary btn-sm" data-copy-text="${escapeHtml(copyValue)}">Copy</button></div>` : ""}
        ${href && !note ? `<div class="pay-method-url-row"><a class="pay-method-url" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(href)}</a></div>` : ""}
      </div>
      ${qrSvg ? `<div class="pay-qr-wrap">${qrSvg}<span class="pay-qr-caption">Scan to pay with ${escapeHtml(item.label || "this method")}</span></div>` : ""}
    </div>`);
  }
  if (!cards.length) return "";
  return `<div class="pay-methods"><p class="pay-methods-heading"><strong>Ways to pay</strong></p>${cards.join("")}</div>`;
}

function expiredEstimateBanner(estimate, { owner = false, source } = {}) {
  const zoneSource = source || estimate;
  if (!estimate?.valid_until || !validUntilHasPassed(estimate.valid_until, new Date(), expiryTimeZone(zoneSource))) return "";
  if (estimate.status === "accepted" || estimate.status === "invoiced" || estimate.status === "declined") return "";
  const pretty = formatValidUntil(estimate.valid_until);
  const zoneNote = validUntilZoneNote(zoneSource, { expired: true });
  if (owner) {
    return `<div class="banner banner-amber">This estimate expired after ${escapeHtml(pretty)}. ${escapeHtml(zoneNote)} Extend the valid-until date so the customer can approve or request changes.</div>`;
  }
  return `<div class="banner banner-amber">This estimate expired after ${escapeHtml(pretty)}. ${escapeHtml(zoneNote)} Ask the business to extend the date if you still want to approve it or request changes.</div>`;
}

function invoiceDueBanner(doc, { owner = false } = {}) {
  const due = formatCents(invoiceBalanceCents(doc));
  if (doc.deposit_cents) {
    const total = formatCents(doc.total_cents);
    const deposit = formatCents(doc.deposit_cents);
    if (owner) {
      return `<div class="banner banner-amber">Amount due ${escapeHtml(due)}. The total is ${escapeHtml(total)} and the deposit is ${escapeHtml(deposit)}. Your customer pays you directly. You mark the invoice paid when the money arrives.</div>`;
    }
    return `<div class="banner banner-amber">Amount due ${escapeHtml(due)}. The total is ${escapeHtml(total)} and the deposit is ${escapeHtml(deposit)}. Pay the business directly using the instructions below. This page does not collect a payment.</div>`;
  }
  if (owner) {
    return `<div class="banner banner-amber">Unpaid. Your customer pays you directly. You mark the invoice paid when the money arrives.</div>`;
  }
  return `<div class="banner banner-amber">Amount due. Pay the business directly using the instructions below. This page does not collect a payment.</div>`;
}

function customerDetailsBlock(doc, { phone = true } = {}) {
  const rows = [];
  if (doc.job_site) rows.push(["Job site", escapeHtml(doc.job_site)]);
  if (phone && doc.customer_contact) rows.push(["Phone", escapeHtml(doc.customer_contact)]);
  if (phone && doc.customer_email) {
    rows.push(["Email", escapeHtml(doc.customer_email)]);
  }
  if (!rows.length) return "";
  return `<dl class="doc-details">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
}

function sendChannelLabel(channel) {
  if (channel === "email") return "Send via Email";
  if (channel === "both") return "Send via Email &amp; Text";
  return "Send via Text";
}

function channelButtonsBlock(payloads) {
  return `<div class="send-channels">
        <p class="send-label">Send with another app</p>
        <div class="channel-grid">
          <a class="btn btn-secondary channel-btn" data-channel-launch="imessage" data-channel-imessage href="${escapeHtml(payloads.imessageHref)}">iMessage</a>
          <a class="btn btn-secondary channel-btn" data-channel-launch="android_sms" data-channel-android href="${escapeHtml(payloads.androidSmsHref)}">Android Messages</a>
          <a class="btn btn-secondary channel-btn" data-channel-launch="messenger" data-channel-messenger href="${escapeHtml(payloads.messengerHref)}" target="_blank" rel="noopener noreferrer">Messenger</a>
          <a class="btn btn-secondary channel-btn" data-channel-launch="whatsapp" data-channel-whatsapp href="${escapeHtml(payloads.whatsappHref)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a class="btn btn-secondary channel-btn" data-channel-launch="email" data-channel-email href="${escapeHtml(payloads.mailtoHref)}">Email</a>
          <button type="button" class="btn btn-secondary channel-btn" data-channel-launch="copy" data-copy-message="${escapeHtml(payloads.smsMessage)}">Copy Message</button>
          <button type="button" class="btn btn-secondary channel-btn" data-channel-launch="native_share" data-native-share hidden>More&hellip;</button>
        </div>
        <p class="send-toast" data-send-toast role="status" aria-live="polite" hidden></p>
      </div>`;
}

function sendTweakBlock(payloads, idPrefix) {
  return `<details class="send-tweak">
        <summary>Customize this message</summary>
        <div class="field">
          <label for="${idPrefix}-tweak-sms">Text / Message</label>
          <textarea id="${idPrefix}-tweak-sms" rows="4" data-tweak-sms>${escapeHtml(payloads.smsMessage)}</textarea>
        </div>
        <div class="field">
          <label for="${idPrefix}-tweak-subject">Email subject</label>
          <input id="${idPrefix}-tweak-subject" type="text" data-tweak-subject value="${escapeHtml(payloads.emailSubject)}">
        </div>
        <div class="field">
          <label for="${idPrefix}-tweak-email">Email body</label>
          <textarea id="${idPrefix}-tweak-email" rows="4" data-tweak-email>${escapeHtml(payloads.emailBody)}</textarea>
        </div>
        <p class="page-lead">Edits here apply to this send only. <a href="/settings#customer-messages">Edit default message settings</a>.</p>
      </details>`;
}

function sendEstimateCard({ user, estimate, shareUrl, channel, canSend }) {
  const phone = String(estimate.customer_contact || "");
  const email = String(estimate.customer_email || "");
  const payloads = buildSendPayloads({
    user,
    docType: "estimate",
    doc: estimate,
    totalLabel: formatCents(estimate.total_cents),
    shareUrl,
  });
  const smsHref = buildSmsHref(phone, payloads.smsMessage);
  const mailHref = payloads.mailtoHref;
  const editHref = `/estimates/${estimate.id}/edit`;
  const primaryHref = channel === "email" ? mailHref : smsHref;
  const recipient = (label, value) =>
    `<div><dt>${label}</dt><dd>${value ? escapeHtml(value) : `<span class="send-missing">Not added</span> <a href="${editHref}">Add</a>`}</dd></div>`;
  return `<section class="card send-card" data-send-card data-doc-type="estimate" data-estimate-id="${estimate.id}" data-channel="${channel}" data-can-send="${canSend ? "1" : "0"}" data-phone="${escapeHtml(phone)}" data-email="${escapeHtml(email)}" data-share-url="${escapeHtml(shareUrl)}" data-message="${escapeHtml(payloads.smsMessage)}" data-email-body="${escapeHtml(payloads.emailBody)}" data-subject="${escapeHtml(payloads.emailSubject)}" data-sms-href="${escapeHtml(smsHref)}" data-mail-href="${escapeHtml(mailHref)}">
      <div class="send-head">
        <h2 class="card-title">Send Estimate</h2>
        <a class="send-defaults-link" href="/settings#customer-messages">Message settings</a>
      </div>
      <p class="send-label">Send via</p>
      ${sendChoicePills(channel, { name: "send_channel", attr: " data-send-channel" })}
      <dl class="doc-details send-recipient">
        ${recipient("Phone", phone)}
        ${recipient("Email", email)}
        <div class="send-edit"><a href="${editHref}">Edit phone, email, or job site</a></div>
      </dl>
      <p class="send-error" data-send-error role="alert" hidden></p>
      ${
        canSend
          ? `<div class="btn-stack share-actions">
        <button type="button" class="btn btn-primary btn-full" data-copy-text="${escapeHtml(shareUrl)}" data-send-copy data-copy-quote>Copy Quote Link</button>
        <a class="btn btn-secondary btn-full" data-send-launch="sms" href="${escapeHtml(smsHref)}">Text (SMS)</a>
        <a class="btn btn-secondary btn-full" data-send-launch="email" href="${escapeHtml(mailHref)}">Email</a>
      </div>
      <div class="send-steps" data-send-steps hidden>
        <p class="send-steps-title">Both: send the text, then the email.</p>
        <a class="btn btn-secondary btn-full" data-send-step-sms href="${escapeHtml(smsHref)}">1. Text opened (tap to reopen)</a>
        <a class="btn btn-primary btn-full" data-send-step-mail href="${escapeHtml(mailHref)}">2. Open Email now &rarr;</a>
        <button type="button" class="btn btn-secondary btn-full" data-copy-text="${escapeHtml(shareUrl)}" data-send-copy>Copy link</button>
      </div>
      ${channelButtonsBlock(payloads)}
      ${sendTweakBlock(payloads, `est-${estimate.id}`)}`
          : `<div class="banner banner-amber">Add a customer name, at least one line item, and a price above $0 before sending.</div>
      <a class="btn btn-secondary btn-full" href="${editHref}">Edit estimate</a>`
      }
      <p class="page-lead send-note">Opens your own messaging or email app with the message and approval link filled in. ${escapeHtml(APP_NAME)} does not send it for you.</p>
    </section>`;
}

function savedSendBanner({ user, estimate, shareUrl, channel, canSend }) {
  if (!channel) return "";
  const payloads = buildSendPayloads({
    user,
    docType: "estimate",
    doc: estimate,
    totalLabel: formatCents(estimate.total_cents),
    shareUrl,
  });
  const smsHref = escapeHtml(buildSmsHref(estimate.customer_contact, payloads.smsMessage));
  const mailHref = escapeHtml(payloads.mailtoHref);
  const copy = `<button type="button" class="btn btn-secondary btn-full" data-copy-text="${escapeHtml(shareUrl)}" data-send-copy>Copy link</button>`;
  let actions;
  if (!canSend) {
    actions = `<p class="page-lead">Add a customer name, at least one line item, and a price above $0 before sending.</p>`;
  } else if (channel === "both") {
    actions = `<div class="btn-stack">
          <a class="btn btn-primary btn-full" data-banner-sms data-send-launch="sms" href="${smsHref}">1. Open Text</a>
          <a class="btn btn-primary btn-full" data-banner-mail data-send-launch="email" href="${mailHref}">2. Open Email now &rarr;</a>
          ${copy}
        </div>`;
  } else if (channel === "email") {
    actions = `<div class="btn-stack">
          <a class="btn btn-primary btn-full" data-banner-mail data-send-launch="email" href="${mailHref}">Open Email</a>
          ${copy}
        </div>`;
  } else {
    actions = `<div class="btn-stack">
          <a class="btn btn-primary btn-full" data-banner-sms data-send-launch="sms" href="${smsHref}">Open Text</a>
          ${copy}
        </div>`;
  }
  return `<section class="card send-banner" data-send-banner data-channel="${channel}">
      <h2 class="card-title">Estimate saved! Tap below to send:</h2>
      ${actions}
    </section>`;
}


function invoiceActions(estimate) {
  const linked = estimate.linked_invoices || [];
  const deposit = Number(estimate.deposit_cents) || 0;
  const hasDeposit = linked.some((inv) => inv.invoice_kind === "deposit");
  const hasBalance = linked.some((inv) => inv.invoice_kind === "balance" || inv.invoice_kind === "full");
  const links = linked.map((inv) => `<a class="btn btn-secondary btn-full" href="/invoices/${inv.id}">View ${inv.invoice_kind === "deposit" ? "deposit invoice" : inv.invoice_kind === "balance" ? "balance invoice" : "invoice"}</a>`).join("");
  if (estimate.status === "accepted" && linked.length === 0) {
    if (deposit > 0 && deposit < estimate.total_cents) {
      return `<form method="POST" action="/estimates/${estimate.id}/convert"><input type="hidden" name="kind" value="deposit"><button class="btn btn-primary btn-full" type="submit">Create Deposit Invoice</button></form>
        <form method="POST" action="/estimates/${estimate.id}/convert"><input type="hidden" name="kind" value="full"><button class="btn btn-secondary btn-full" type="submit">Create Full Invoice</button></form>`;
    }
    return `<form method="POST" action="/estimates/${estimate.id}/convert"><button class="btn btn-primary btn-full" type="submit">Turn into invoice</button></form>`;
  }
  if (hasDeposit && !hasBalance && (estimate.status === "invoiced" || estimate.status === "accepted")) {
    return `${links}<form method="POST" action="/estimates/${estimate.id}/convert"><input type="hidden" name="kind" value="balance"><button class="btn btn-primary btn-full" type="submit">Create Remaining Balance Invoice</button></form>`;
  }
  return links;
}

export function renderEstimatePreviewPage({ user, estimate, baseUrl, error, sendChannel = "", notice = "", referralPrompt = "" }) {
  const stageLocked = estimate.status === "invoiced" && Boolean(estimate.invoice_id);
  const stageChoices = ESTIMATE_STATUSES.filter((st) => st !== "invoiced" || estimate.invoice_id);
  const shareUrl = baseUrl ? `${baseUrl}/e/${estimate.share_token}` : `/e/${estimate.share_token}`;
  const smsBody = `Hi${estimate.customer_name ? " " + estimate.customer_name : ""}, here is your estimate from ${user.business_name}: ${shareUrl}`;
  const smsHref = buildSmsHref(estimate.customer_contact, smsBody);
  const canFollowUp = estimate.status === "sent" || estimate.status === "changes_requested";
  const followBody = followUpSmsBody({
    customerName: estimate.customer_name,
    businessName: user.business_name,
    shareUrl,
    validUntil: estimate.valid_until,
    timeZone: expiryTimeZone(user),
  });
  const followHref = buildSmsHref(estimate.customer_contact, followBody);
  const sentLabel = canFollowUp ? sentAgoLabel(estimate.sent_at) : "";
  const canSend = estimate.items.length > 0 && estimate.customer_name && estimate.total_cents > 0;
  const canMarkSent = canSend && (estimate.status === "draft" || estimate.status === "changes_requested");
  const canShare = canSend && estimate.status !== "draft";
  const channel = sendChannel || defaultSendChannel(estimate);
  const body = `
    ${savedSendBanner({ user, estimate, shareUrl, channel: sendChannel, canSend })}
    ${referralPrompt || ""}
    <div class="page-head no-print">
      <a href="/" class="back-link">${icon("arrowLeft", "icon icon-sm")} All work</a>
      <h1>Estimate #${estimate.doc_number}</h1>
      <div class="status-meta-row">${statusPill(estimate.status)}${estimate.revision > 1 ? ` <span class="rev-pill">Rev ${escapeHtml(String(estimate.revision))}</span>` : ""}</div>
    </div>
    ${renderQuoteStageBar(estimate)}
    ${sendEstimateCard({ user, estimate, shareUrl, channel, canSend })}
    ${notice ? `<div class="banner banner-green" role="status">${escapeHtml(notice)}</div>` : ""}
    ${error ? `<div class="banner banner-red">${escapeHtml(error)}</div>` : ""}
    ${expiredEstimateBanner(estimate, { owner: true, source: user })}
    ${estimate.status === "changes_requested" ? `<div class="banner banner-amber">Customer asked for changes: ${escapeHtml(estimate.change_request_note)}</div>` : ""}
    ${estimate.status === "declined" ? `<div class="banner banner-amber">Customer declined this estimate.${estimate.decline_note ? ` ${escapeHtml(estimate.decline_note)}` : ""} Edit it to reopen as a draft.</div>` : ""}
    ${approvalBlock(estimate, { acceptedHref: `/estimates/${estimate.id}/accepted`, historyHrefBase: `/estimates/${estimate.id}/approvals` })}
    ${
      estimate.changed_after_approval && estimate.pending_diff
        ? renderChangeDiffCard(estimate.pending_diff, {
            heading: "Mid-job changes awaiting approval",
            subtext: "Your customer link stays the same—they can review and approve these updates right on the existing link.",
          })
        : ""
    }
    <article class="doc-card">
      ${logoImg(user.logo_data_url, user.business_name)}<div class="doc-kicker">${escapeHtml(user.business_name)}</div>
      <h2>${escapeHtml(estimate.job_title || "Estimate")}</h2>
      <p>Prepared for ${escapeHtml(estimate.customer_name || "Customer")}</p>
      ${customerDetailsBlock(estimate)}
      ${renderDocumentLines(estimate.items)}
      ${totalsBlock(estimate, "Total")}
      ${validUntilLine(estimate.valid_until, user)}
      ${user.timezone_confirmed ? "" : `<p class="page-lead"><a href="/settings">Choose a time zone in Settings.</a></p>`}
      ${estimate.notes ? `<p class="doc-notes"><strong>Notes:</strong> ${escapeHtml(estimate.notes)}</p>` : ""}
      ${estimate.not_included ? `<p>Not included: ${escapeHtml(estimate.not_included)}</p>` : ""}
      ${estimate.payment_instructions ? `<p class="doc-notes"><strong>Payment instructions:</strong> ${escapeHtml(estimate.payment_instructions)}</p>` : ""}
    </article>
    ${
      canFollowUp
        ? `<section class="card follow-up-card">
            ${sentLabel ? `<p class="page-lead">${escapeHtml(sentLabel)}</p>` : ""}
            <a class="btn btn-secondary btn-full" href="${escapeHtml(followHref)}">Follow up by text</a>
            <p class="page-lead">This opens your own messaging app with a short reminder. ${escapeHtml(APP_NAME)} does not send the text.</p>
          </section>`
        : ""
    }
    <div class="btn-stack">
      ${
        estimate.status === "draft" ||
        estimate.status === "changes_requested" ||
        estimate.status === "accepted" ||
        estimate.status === "sent" ||
        estimate.status === "declined"
          ? `<a href="/estimates/${estimate.id}/edit" class="btn btn-secondary btn-full">${
              estimate.status === "accepted" || estimate.changed_after_approval
                ? "Edit quote / add changes"
                : "Edit estimate"
            }</a>`
          : ""
      }
      ${
        canMarkSent
          ? `<form method="POST" action="/estimates/${estimate.id}/send"><button class="btn btn-primary btn-full" type="submit">Mark as sent</button></form>`
          : ""
      }
      ${
        canShare
          ? `<button type="button" class="btn btn-secondary btn-full" data-copy-text="${escapeHtml(shareUrl)}" data-copy-quote>Copy Quote Link</button>`
          : ""
      }
      ${estimate.status !== "draft" ? `<p class="share-url">${escapeHtml(shareUrl)}</p>` : `<p class="page-lead">The customer link stays closed until you mark this estimate as sent.</p>`}
      ${invoiceActions(estimate)}
      <form method="POST" action="/estimates/${estimate.id}/duplicate"><button type="submit" class="btn btn-secondary btn-full">${icon("copy")}<span>Duplicate quote</span></button></form>
      <button type="button" class="btn btn-secondary btn-full" data-print>${icon("printer")}<span>Print or save PDF</span></button>
    </div>
    ${approvalCopiesSection(estimate)}
    <section class="card quote-manage" aria-labelledby="quote-manage-title">
      <h2 class="card-title" id="quote-manage-title">Stage</h2>
      ${
        stageLocked
          ? `<div class="stage-current">${statusPill(estimate.status)}<span class="page-lead">This estimate has an invoice, so it stays Invoiced.${estimate.invoice_id ? ` <a href="/invoices/${estimate.invoice_id}">View invoice</a>` : ""}</span></div>`
          : `<form method="POST" action="/estimates/${estimate.id}/status" class="stage-form">
              <label for="quote-stage" class="stage-label">Move this quote to</label>
              <div class="stage-controls">
                <select id="quote-stage" name="status">
                  ${stageChoices.map((st) => `<option value="${st}"${st === estimate.status ? " selected" : ""}>${escapeHtml(STATUS_LABELS[st] || st)}</option>`).join("")}
                </select>
                <button type="submit" class="btn btn-secondary">Update stage</button>
              </div>
            </form>`
      }
      <details class="delete-quote">
        <summary>Delete estimate</summary>
        <p class="page-lead">Delete estimate #${escapeHtml(String(estimate.doc_number))}? This cannot be undone.${estimate.invoice_id ? " Its invoice stays in your list." : ""}</p>
        <form method="POST" action="/estimates/${estimate.id}/delete" class="delete-quote-actions">
          <input type="hidden" name="confirm" value="yes">
          <button type="submit" class="btn btn-danger">Yes, delete estimate #${escapeHtml(String(estimate.doc_number))}</button>
        </form>
      </details>
    </section>
`;
  return layout({ title: `Estimate #${estimate.doc_number}`, user, activeNav: "estimates", body, narrow: true });
}

function sendInvoiceCard({ user, invoice, shareUrl }) {
  const phone = String(invoice.customer_contact || "");
  const email = String(invoice.customer_email || "");
  const balanceCents = invoiceBalanceCents(invoice);
  const payloads = buildSendPayloads({
    user,
    docType: "invoice",
    doc: { ...invoice, doc_number: invoiceDisplayNumber(invoice) },
    totalLabel: formatCents(balanceCents),
    shareUrl,
  });
  const smsHref = buildSmsHref(phone, payloads.smsMessage);
  return `<section class="card send-card" data-send-card data-doc-type="invoice" data-invoice-id="${invoice.id}" data-channel="sms" data-can-send="1" data-phone="${escapeHtml(phone)}" data-email="${escapeHtml(email)}" data-share-url="${escapeHtml(shareUrl)}" data-message="${escapeHtml(payloads.smsMessage)}" data-email-body="${escapeHtml(payloads.emailBody)}" data-subject="${escapeHtml(payloads.emailSubject)}" data-sms-href="${escapeHtml(smsHref)}" data-mail-href="${escapeHtml(payloads.mailtoHref)}">
      <div class="send-head">
        <h2 class="card-title">Send Invoice</h2>
        <a class="send-defaults-link" href="/settings#customer-messages">Message settings</a>
      </div>
      <div class="btn-stack">
        <a class="btn btn-primary btn-full" data-send-action data-channel-launch="sms" href="${escapeHtml(smsHref)}">Send by text</a>
        <button type="button" class="btn btn-secondary btn-full" data-copy-text="${escapeHtml(shareUrl)}" data-send-copy>Copy share link</button>
      </div>
      ${channelButtonsBlock(payloads)}
      ${sendTweakBlock(payloads, `inv-${invoice.id}`)}
      <p class="page-lead send-note">Opens your own messaging or email app with the message and invoice link filled in. ${escapeHtml(APP_NAME)} does not send it for you.</p>
    </section>`;
}

export function renderInvoicePage({ user, invoice, baseUrl, notice = "" }) {
  const paid = invoice.status === "paid" && invoice.paid_at;
  const shareUrl = baseUrl ? `${baseUrl}/i/${invoice.share_token}` : `/i/${invoice.share_token}`;
  const body = `
    <div class="page-head no-print">
      <a href="/?filter=invoices" class="back-link">${icon("arrowLeft", "icon icon-sm")} All invoices</a>
      <h1>Invoice #${invoiceDisplayNumber(invoice)} ${invoiceKindBadge(invoice)}</h1>
      <div>${statusPill(paid ? "paid" : "unpaid")}</div>
      <p class="page-lead">${escapeHtml(invoiceSentAgoLabel(invoice))}</p>
    </div>
    ${notice ? `<div class="banner banner-green no-print" role="status">${escapeHtml(notice)}</div>` : ""}
    ${paid ? `<div class="banner banner-green no-print">Paid on ${escapeHtml(formatShortDate(invoice.paid_at, businessDisplayTimeZone(user)))}.</div>` : invoiceDueBanner(invoice, { owner: true })}
    ${renderInvoiceStageBar(invoice)}
    ${sendInvoiceCard({ user, invoice, shareUrl })}
    <article class="doc-card printable-ledger">
      ${logoImg(user.logo_data_url, user.business_name)}<div class="doc-kicker">${escapeHtml(user.business_name)} · Invoice #${invoiceDisplayNumber(invoice)}${invoice.invoice_kind === "deposit" ? " · Deposit" : invoice.invoice_kind === "balance" ? " · Balance" : ""}</div>
      <h2>${escapeHtml(invoice.job_title || "Invoice")}</h2>
      <p>Bill to <strong>${escapeHtml(invoice.customer_name)}</strong></p>
      ${invoice.due_label ? `<p class="muted">Terms: ${escapeHtml(invoice.due_label)}</p>` : ""}
      ${customerDetailsBlock(invoice)}
      ${renderDocumentLines(invoice.items)}
      ${totalsBlock(invoice, paid ? "Total paid" : "Amount due", { invoice: true })}
      ${invoice.notes ? `<p class="doc-notes"><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</p>` : ""}
      ${paymentInstructionsLine(invoice.payment_instructions)}
      ${paymentMethodsBlock(invoice.payment_methods)}
      <p class="pay-note">Your customer pays you directly with a 0% invoice cut. You mark the invoice paid. KovaQuote does not collect this payment.</p>
    </article>
    <div class="btn-stack no-print">
      <a class="btn btn-secondary btn-full" href="/invoices/${invoice.id}/edit">${icon("pen")}<span>Edit invoice</span></a>
      ${invoice.sent_at ? "" : `<form method="POST" action="/invoices/${invoice.id}/send"><button class="btn btn-secondary btn-full" type="submit">Mark as sent</button></form>`}
      <a class="btn btn-secondary btn-full" href="/i/${escapeHtml(invoice.share_token)}">Open customer view</a>
      ${
        paid
          ? `<form method="POST" action="/invoices/${invoice.id}/mark-unpaid"><button class="btn btn-secondary btn-full" type="submit">Mark as unpaid</button></form>`
          : `<form method="POST" action="/invoices/${invoice.id}/mark-paid"><button class="btn btn-primary btn-full" type="submit">Mark as paid</button></form>`
      }
      <button type="button" class="btn btn-secondary btn-full" data-print>${icon("printer")}<span>Print or save PDF</span></button>
    </div>
    <section class="card quote-manage no-print" aria-label="Manage invoice">
      <details class="delete-quote">
        <summary>Delete invoice</summary>
        <p class="page-lead">Delete invoice #${escapeHtml(invoiceDisplayNumber(invoice))}? This cannot be undone.${invoice.estimate_id ? " Its linked estimate will return to Accepted." : ""}</p>
        <form method="POST" action="/invoices/${invoice.id}/delete" class="delete-quote-actions" data-confirm-delete="Delete invoice #${escapeHtml(invoiceDisplayNumber(invoice))}? This cannot be undone.">
          <input type="hidden" name="confirm" value="yes">
          <button type="submit" class="btn btn-danger">Yes, delete invoice #${escapeHtml(invoiceDisplayNumber(invoice))}</button>
        </form>
      </details>
    </section>`;
  return layout({ title: `Invoice #${invoiceDisplayNumber(invoice)}`, user, activeNav: "invoices", body, narrow: true });
}

export function renderPublicEstimatePage({ doc, message, error }) {
  const closed = doc.status === "accepted" || doc.status === "invoiced";
  const declined = doc.status === "declined";
  const expired = !closed && !declined && validUntilHasPassed(doc.valid_until, new Date(), expiryTimeZone(doc));
  const canRespond = estimateApprovalOpen(doc, new Date(), expiryTimeZone(doc));
  const body = `
    <article class="doc-card public-doc">
      ${logoImg(doc.logo_data_url, doc.business_name)}<div class="doc-kicker">${escapeHtml(doc.business_name)}</div>
      <div class="doc-meta">Estimate #${doc.doc_number}${doc.revision > 1 ? ` · Rev ${escapeHtml(String(doc.revision))}` : ""} · ${escapeHtml(STATUS_LABELS[doc.status] || doc.status)}</div>
      <h1>${escapeHtml(doc.job_title || "Estimate")}</h1>
      <p>Prepared for ${escapeHtml(doc.customer_name || "Customer")}</p>
      ${customerDetailsBlock(doc, { phone: false })}
      ${message ? `<div class="banner banner-green">${escapeHtml(message)}</div>` : ""}
      ${error ? `<div class="banner banner-red">${escapeHtml(error)}</div>` : ""}
      ${expired ? expiredEstimateBanner(doc, { source: doc }) : ""}
      ${doc.status === "changes_requested" && doc.change_request_note ? `<div class="banner banner-amber">You asked for changes: ${escapeHtml(doc.change_request_note)}</div>` : ""}
      ${declined ? `<div class="banner banner-amber">You declined this estimate.${doc.decline_note ? ` ${escapeHtml(doc.decline_note)}` : ""}</div>` : ""}
      ${approvalBlock(doc, { acceptedHref: `/e/${doc.share_token}/accepted`, historyHrefBase: `/e/${doc.share_token}/accepted` })}
      ${
        doc.changed_after_approval && doc.pending_diff
          ? renderChangeDiffCard(doc.pending_diff, {
              heading: "Updated during job — changes since your last approval",
              subtext: "Review the updates below along with the full updated quote. You can approve right on this same link.",
            })
          : ""
      }
      ${renderDocumentLines(doc.items)}
      ${totalsBlock(doc, "Total")}
      ${validUntilLine(doc.valid_until, doc)}
      ${doc.not_included ? `<p>Not included: ${escapeHtml(doc.not_included)}</p>` : ""}
    </article>
    ${
      closed
        ? `<p class="center-note">This estimate is approved. No account was needed.</p>`
        : declined
          ? `<p class="center-note">This estimate is declined. Ask the business if you want an updated estimate.</p>`
        : canRespond
          ? `<form method="POST" action="/e/${escapeHtml(doc.share_token)}/approve" class="card esign-card btn-stack" data-approval-form>
            <h2 class="card-title">${doc.changed_after_approval ? "Approve updated changes" : "Approve estimate"}</h2>
            <input type="hidden" name="content_version" value="${escapeHtml(doc.content_version || "")}">
            ${
              doc.esignature_enabled !== false
                ? `<div class="field">
                    <label for="approver_name">Full name (typed e-signature)</label>
                    <input id="approver_name" name="approver_name" maxlength="120" required value="${escapeHtml(doc.customer_name || "")}" placeholder="Type your full name" data-sig-name>
                  </div>
                  <div class="sig-preview-wrap" aria-live="polite">
                    <span class="sig-preview-label">Signature preview</span>
                    <div class="sig-preview" data-sig-preview>${escapeHtml(doc.customer_name || "")}</div>
                  </div>
                  <div class="field">
                    <div class="sig-pad-head">
                      <label>Draw signature (optional)</label>
                      <button type="button" class="btn btn-secondary btn-sm" data-sig-clear>Clear</button>
                    </div>
                    <div class="sig-pad-wrap">
                      <canvas class="sig-canvas" width="560" height="160" data-sig-pad aria-label="Draw your signature"></canvas>
                    </div>
                    <input type="hidden" name="signature_drawn" value="" data-sig-input>
                  </div>
                  <label class="esign-ack">
                    <input type="checkbox" name="esign_acknowledged" value="1" required>
                    <span>${escapeHtml(DEFAULT_ACKNOWLEDGMENT_TEXT)}</span>
                  </label>
                  <button class="btn btn-primary btn-full" type="submit">${doc.changed_after_approval ? "Sign &amp; approve changes" : "Sign &amp; approve estimate"}</button>`
                : `<div class="field"><label for="approver_name">Your name</label><input id="approver_name" name="approver_name" maxlength="120" value="${escapeHtml(doc.customer_name || "")}"></div>
                  <button class="btn btn-primary btn-full" type="submit">${doc.changed_after_approval ? "Approve changes" : "Approve estimate"}</button>`
            }
          </form>
          <form method="POST" action="/e/${escapeHtml(doc.share_token)}/request-changes" class="btn-stack">
            <div class="field"><label for="note">Request changes</label><textarea id="note" name="note" maxlength="1000" required placeholder="What should change?"></textarea></div>
            <button class="btn btn-secondary btn-full" type="submit">Request changes</button>
          </form>
          <form method="POST" action="/e/${escapeHtml(doc.share_token)}/decline" class="btn-stack">
            <div class="field"><label for="decline_note">Decline</label><textarea id="decline_note" name="note" maxlength="500" placeholder="Optional note"></textarea></div>
            <button class="btn btn-secondary btn-full" type="submit">Decline estimate</button>
          </form>`
          : `<p class="center-note">Approval, change requests, and decline stay closed until the valid-until date is extended.</p>`
    }
    <button type="button" class="btn btn-secondary btn-full" data-print>Print or save PDF</button>
    <p class="center-note">No account or sign-in required.</p>
    ${(!doc.plan || doc.plan === "free") ? `<p class="public-built-with">Built with KovaQuote. Send clean quotes from your phone, free for 5 a month. <a href="https://kovaquote.com/free-quote-generator?utm_source=product&amp;utm_medium=quote_footer&amp;utm_campaign=plg">Try it free</a></p>` : ""}`;
  return publicLayout({ title: `Estimate from ${doc.business_name}`, body });
}

export function renderPublicInvoicePage({ doc }) {
  const paid = doc.status === "paid" && doc.paid_at;
  const body = `
    <article class="doc-card public-doc">
      ${logoImg(doc.logo_data_url, doc.business_name)}<div class="doc-kicker">${escapeHtml(doc.business_name)}</div>
      <div class="doc-meta">Invoice #${invoiceDisplayNumber(doc)}${doc.invoice_kind === "deposit" ? " · Deposit" : doc.invoice_kind === "balance" ? " · Balance" : ""}</div>
      <h1>${escapeHtml(doc.job_title || "Invoice")}</h1>
      <p>Bill to ${escapeHtml(doc.customer_name)}</p>
      ${customerDetailsBlock(doc, { phone: false })}
      ${paid ? `<div class="banner banner-green">Paid on ${escapeHtml(formatShortDate(doc.paid_at, businessDisplayTimeZone(doc)))}. Thank you!</div>` : invoiceDueBanner(doc)}
      ${renderDocumentLines(doc.items)}
      ${totalsBlock(doc, paid ? "Total paid" : "Amount due", { invoice: true })}
      ${paymentInstructionsLine(doc.payment_instructions)}
      ${paymentMethodsBlock(doc.payment_methods)}
    </article>
    <button type="button" class="btn btn-secondary btn-full" data-print>Print or save PDF</button>
    <p class="center-note">No account or sign-in required.</p>
    ${(!doc.plan || doc.plan === "free") ? `<p class="public-built-with">Built with KovaQuote. Send clean quotes from your phone, free for 5 a month. <a href="https://kovaquote.com/free-quote-generator?utm_source=product&amp;utm_medium=quote_footer&amp;utm_campaign=plg">Try it free</a></p>` : ""}`;
  return publicLayout({ title: `Invoice from ${doc.business_name}`, body });
}

const MESSAGE_TOGGLE_DEFS = [
  { key: "include_price", label: "Price / total" },
  { key: "include_job_site", label: "Job site / address" },
  { key: "include_number", label: "Estimate / invoice number" },
  { key: "include_date", label: "Valid-until / due date" },
  { key: "include_business_phone", label: "Business phone" },
  { key: "include_notes", label: "Job title / notes" },
  { key: "include_link", label: "Quote / invoice link" },
];

function renderMessageSettingsCard(user) {
  const settings = parseMessageSettings(user.message_settings);
  const sampleDoc = {
    docType: "estimate",
    customerName: "Alex Rivera",
    businessName: user.business_name || "Your Shop",
    businessPhone: user.business_phone || "(555) 234-5678",
    docNumber: 1042,
    jobTitle: "Kitchen sink & shutoff valve",
    jobSite: "77 Elm St",
    totalLabel: "$450.00",
    validUntil: "2027-01-15",
    dueDate: "Due upon completion",
    notes: "Permit fees not included",
    shareUrl: "https://kovaquote.com/e/sample-link",
  };
  const smsPreview = renderCustomerMessage({ channel: "sms", settings, ...sampleDoc }).body;
  const emailPreview = renderCustomerMessage({ channel: "email", settings, ...sampleDoc });

  const renderToggles = (prefix, cfg) =>
    MESSAGE_TOGGLE_DEFS.map(
      ({ key, label }) =>
        `<label class="toggle-item"><input type="checkbox" name="${prefix}_${key}" value="1" data-msg-toggle="${prefix}:${key}"${cfg[key] ? " checked" : ""}><span>${label}</span></label>`,
    ).join("");

  const renderTokenBar = (targetId) =>
    `<div class="token-bar" aria-label="Insert placeholder">${MESSAGE_PLACEHOLDERS.map(
      (p) =>
        `<button type="button" class="token-pill" data-insert-token="${escapeHtml(p.token)}" data-insert-target="${targetId}">${escapeHtml(p.token)}</button>`,
    ).join("")}</div>`;

  return `<section class="card" id="customer-messages" data-message-settings data-business-name="${escapeHtml(user.business_name || "Your Shop")}" data-business-phone="${escapeHtml(user.business_phone || "")}">
      <h2 class="card-title">Customer messages</h2>
      <p class="page-lead">Choose what goes into every text and email you send. Leave a custom template blank to keep the standard message with your selected details.</p>
      <form method="POST" action="/settings/messages">
        <input type="hidden" name="sms_form_present" value="1">
        <input type="hidden" name="email_form_present" value="1">

        <div class="msg-settings-section">
          <div class="msg-section-head">
            <h3>Text / Message</h3>
            <button type="submit" name="reset" value="sms" class="btn btn-secondary btn-compact">Reset to default</button>
          </div>
          <p class="page-lead">Used for iMessage, Android Messages, WhatsApp, Messenger, and Copy Message.</p>
          <div class="toggle-grid">${renderToggles("sms", settings.sms)}</div>
          <div class="field">
            <label for="sms_template">Blanket custom text template (optional)</label>
            ${renderTokenBar("sms_template")}
            <textarea id="sms_template" name="sms_template" rows="4" maxlength="1500" data-msg-template="sms" placeholder="Leave blank for the standard message...">${escapeHtml(settings.sms.template)}</textarea>
          </div>
          <div class="msg-preview">
            <span class="msg-preview-label">Text preview</span>
            <pre class="msg-preview-box" data-preview-sms>${escapeHtml(smsPreview)}</pre>
          </div>
        </div>

        <div class="msg-settings-section">
          <div class="msg-section-head">
            <h3>Email</h3>
            <button type="submit" name="reset" value="email" class="btn btn-secondary btn-compact">Reset to default</button>
          </div>
          <div class="toggle-grid">${renderToggles("email", settings.email)}</div>
          <div class="field">
            <label for="email_subject_template">Blanket email subject template (optional)</label>
            ${renderTokenBar("email_subject_template")}
            <input id="email_subject_template" name="email_subject_template" type="text" maxlength="200" data-msg-template="email_subject" value="${escapeHtml(settings.email.subject_template)}" placeholder="Estimate {{number}} from {{business_name}}">
          </div>
          <div class="field">
            <label for="email_template">Blanket email body template (optional)</label>
            ${renderTokenBar("email_template")}
            <textarea id="email_template" name="email_template" rows="4" maxlength="1500" data-msg-template="email" placeholder="Leave blank for the standard email...">${escapeHtml(settings.email.template)}</textarea>
          </div>
          <div class="msg-preview">
            <span class="msg-preview-label">Email preview</span>
            <div class="msg-preview-subject"><strong>Subject:</strong> <span data-preview-email-subject>${escapeHtml(emailPreview.subject)}</span></div>
            <pre class="msg-preview-box" data-preview-email-body>${escapeHtml(emailPreview.body)}</pre>
          </div>
        </div>

        <button class="btn btn-primary" type="submit">Save message settings</button>
      </form>
    </section>`;
}

function renderPaymentMethodEditorRow(item, index, total) {
  const preset = PAYMENT_METHOD_PRESETS.find((p) => p.type === item.type) || PAYMENT_METHOD_PRESETS[PAYMENT_METHOD_PRESETS.length - 1];
  const qrChecked = item.qr_enabled ? " checked" : "";
  const qrDetailsHidden = item.qr_enabled || item.qr_url ? "" : " hidden";
  return `<div class="pay-editor-item" data-pay-item data-pay-id="${escapeHtml(item.id || `pm_${index + 1}`)}" data-pay-type="${escapeHtml(item.type || "custom")}">
    <input type="hidden" name="pm_id" value="${escapeHtml(item.id || `pm_${index + 1}`)}">
    <input type="hidden" name="pm_type" value="${escapeHtml(item.type || "custom")}">
    <div class="pay-editor-item-head">
      <strong class="pay-editor-item-title" data-pay-title>${escapeHtml(item.label || preset.label)}</strong>
      <div class="pay-editor-item-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-pay-move="up"${index === 0 ? " disabled" : ""}>Up</button>
        <button type="button" class="btn btn-secondary btn-sm" data-pay-move="down"${index === total - 1 ? " disabled" : ""}>Down</button>
        <button type="button" class="btn btn-secondary btn-sm" data-pay-remove>Remove</button>
      </div>
    </div>
    <div class="pay-editor-grid">
      <div class="field">
        <label>Label</label>
        <input type="text" name="pm_label" maxlength="80" required value="${escapeHtml(item.label || "")}" placeholder="${escapeHtml(preset.label)}" data-pay-field="label">
      </div>
      <div class="field">
        <label>Payment link (optional)</label>
        <input type="url" name="pm_url" maxlength="500" value="${escapeHtml(item.url || "")}" placeholder="${escapeHtml(preset.urlPlaceholder)}" data-pay-field="url">
      </div>
    </div>
    <div class="field">
      <label>Text instructions or handle (optional)</label>
      <input type="text" name="pm_instructions" maxlength="400" value="${escapeHtml(item.instructions || "")}" placeholder="${escapeHtml(preset.instructionsPlaceholder)}" data-pay-field="instructions">
    </div>
    <div class="pay-qr-controls">
      <label class="toggle-item">
        <input type="checkbox" name="pm_qr_enabled" value="1"${qrChecked} data-pay-field="qr_enabled">
        <span>Show scannable QR code on invoices</span>
      </label>
      <div class="field pay-qr-url-field"${qrDetailsHidden} data-pay-qr-wrap>
        <label>Custom QR link (optional — defaults to the payment link above)</label>
        <input type="url" name="pm_qr_url" maxlength="500" value="${escapeHtml(item.qr_url || "")}" placeholder="${escapeHtml(preset.qrPlaceholder || "https://...")}" data-pay-field="qr_url">
      </div>
    </div>
  </div>`;
}

function renderPaymentSettingsCard(user) {
  const effectiveItems = getEffectivePaymentItems(paymentMethodsFromUser(user), { includeDisabled: true });
  const presetButtons = PAYMENT_METHOD_PRESETS.map(
    (p) => `<button type="button" class="token-pill" data-pay-add="${escapeHtml(p.type)}">+ ${escapeHtml(p.label)}</button>`,
  ).join("");
  const rowsHtml = effectiveItems.map((item, idx) => renderPaymentMethodEditorRow(item, idx, effectiveItems.length)).join("");
  const serializedItems = JSON.stringify(effectiveItems);
  const presetsJson = JSON.stringify(PAYMENT_METHOD_PRESETS);
  return `<section class="card" id="payment-methods" data-payment-settings data-payment-presets="${escapeHtml(presetsJson)}">
      <h2 class="card-title">How customers can pay you</h2>
      <p class="page-lead">Add links to payment sites (Venmo, Cash App, PayPal, Stripe, Square, QuickBooks), scannable QR codes, or plain-text instructions. Customers pay you directly—KovaQuote takes 0% and does not collect cards or bank details.</p>
      <form method="POST" action="/settings/payments" data-payment-form>
        <input type="hidden" name="payment_methods_json" value="${escapeHtml(serializedItems)}" data-payment-json>
        <div class="field">
          <label>Quick-add a way to pay</label>
          <div class="token-bar pay-preset-bar">${presetButtons}</div>
        </div>
        <div class="pay-editor-list" data-payment-list>
          ${rowsHtml}
        </div>
        <p class="page-lead pay-empty-note"${effectiveItems.length ? " hidden" : ""} data-payment-empty>No payment buttons added yet—add one above, or use the text-only payment instructions below.</p>
        <div class="field">
          <label for="pay_general_instructions">General / text-only payment instructions (optional)</label>
          <textarea id="pay_general_instructions" name="payment_instructions" maxlength="600" placeholder="e.g. Check, cash, or Zelle to pay@yourshop.com." data-payment-instructions>${escapeHtml(user.payment_instructions || "")}</textarea>
          <p class="page-lead">Use this on its own for text-only instructions, or alongside your payment links and QR codes above.</p>
        </div>
        <div class="msg-preview pay-preview" data-payment-preview>
          <span class="msg-preview-label">Customer invoice preview</span>
          <div data-payment-preview-body>
            ${paymentInstructionsLine(user.payment_instructions)}
            ${paymentMethodsBlock(paymentMethodsFromUser(user))}
          </div>
        </div>
        <div class="btn-row pay-save-row">
          <button class="btn btn-primary" type="submit">Save payment settings</button>
        </div>
      </form>
    </section>`;
}

export function renderSettingsPage({ user, savedItems, message, error, recoveryCode = "", billingReady = false, referralCode = "" }) {
  const items = savedItems
    .map(
      (s) => `<div class="saved-item"><div><strong>${escapeHtml(s.description)}</strong><div class="muted">${formatCents(s.unit_price_cents)}${s.unit ? ` / ${escapeHtml(s.unit)}` : ""}</div></div>
      <div class="action-row-inline"><a class="btn btn-secondary btn-sm" href="/services?edit=${s.id}">Edit</a><form method="POST" action="/settings/saved-items/${s.id}/delete" data-confirm-delete="Remove saved price ${escapeHtml(s.description)}?"><button class="btn btn-secondary btn-sm" type="submit">Remove</button></form></div></div>`,
    )
    .join("");
  const body = `
    <div class="page-head"><h1>Settings</h1></div>
    ${renderReferralPrompt({ code: referralCode || user.referral_code || "" })}
    ${message ? `<div class="banner banner-green">${escapeHtml(message)}</div>` : ""}
    ${error ? `<div class="banner banner-red">${escapeHtml(error)}</div>` : ""}
    <section class="card wizard-settings-banner">
      <div class="wizard-settings-row">
        <div>
          <h2 class="card-title" style="margin-bottom:4px">Guided Setup &amp; Feature Tour</h2>
          <p class="muted" style="margin:0">Walk through your business profile, defaults, payment options (0% cut), starter services, and how KovaQuote works step by step.</p>
        </div>
        <a class="btn btn-primary btn-sm" href="/setup?step=1">${user.onboarding_completed_at ? "Re-open Setup Wizard" : "Launch Setup Wizard"}</a>
      </div>
    </section>
    <section class="card">
      <h2 class="card-title">Business</h2>
      <form method="POST" action="/settings">
        <div class="field"><label for="business_name">Business name</label><input id="business_name" name="business_name" maxlength="120" value="${escapeHtml(user.business_name)}"></div>
        <div class="field"><label for="business_phone">Business phone (optional)</label><input id="business_phone" name="business_phone" type="tel" maxlength="40" value="${escapeHtml(user.business_phone || "")}" placeholder="(555) 234-5678"></div>
        <div class="field"><label for="business_email">Business email (shown on quotes)</label><input id="business_email" name="business_email" type="email" maxlength="200" value="${escapeHtml(user.business_email || "")}"></div>
        <div class="field"><label for="service_trade">Trade / service type</label><input id="service_trade" name="service_trade" maxlength="60" value="${escapeHtml(user.service_trade || "")}" placeholder="Cleaning, Roofing, Handyman"></div>
        <div class="field"><label for="default_tax_percent">Default tax rate (%)</label><input id="default_tax_percent" name="default_tax_percent" type="number" step="0.001" min="0" max="50" inputmode="decimal" value="${escapeHtml(user.default_tax_bps ? formatTaxPercent(user.default_tax_bps) : "")}"></div>
        <div class="field"><label for="default_expiry_days">Default quote expiry (days)</label><input id="default_expiry_days" name="default_expiry_days" type="number" min="1" max="365" value="${escapeHtml(String(user.default_expiry_days || 14))}"></div>
        <div class="field"><label for="default_terms">Default terms or exclusions</label><textarea id="default_terms" name="default_terms" rows="3" maxlength="600">${escapeHtml(user.default_terms || "")}</textarea></div>
        ${user.pay_venmo ? `<input type="hidden" name="pay_venmo" value="${escapeHtml(user.pay_venmo)}">` : ""}
        ${user.pay_cashapp ? `<input type="hidden" name="pay_cashapp" value="${escapeHtml(user.pay_cashapp)}">` : ""}
        ${user.pay_paypal ? `<input type="hidden" name="pay_paypal" value="${escapeHtml(user.pay_paypal)}">` : ""}
        ${user.pay_zelle ? `<input type="hidden" name="pay_zelle" value="${escapeHtml(user.pay_zelle)}">` : ""}
        ${user.pay_links && user.pay_links.length ? `<input type="hidden" name="pay_links" value="${escapeHtml(payLinksText(user.pay_links))}">` : ""}
        <div class="field"><label for="timezone">Time zone</label><select id="timezone" name="timezone">${timeZoneOptions(user)}</select><p class="page-lead">${user.timezone_confirmed ? "Valid-until dates end at midnight in this time zone." : "Choose a time zone. This account does not have a confirmed time zone. Until you choose, a valid-until date stays open through the end of that day in every US time zone. Saving other settings leaves the time zone unset."}</p></div>
        <div class="field esign-toggle-field">
          <input type="hidden" name="esignature_default" value="0">
          <label class="toggle-item">
            <input type="checkbox" id="esignature_default" name="esignature_default" value="1"${user.esignature_default !== false ? " checked" : ""}>
            <span>Require customer e-signature &amp; approval acknowledgment on new quotes by default</span>
          </label>
          <p class="page-lead">You can still turn e-signature on or off for any individual quote.</p>
        </div>
        <button class="btn btn-primary" type="submit">Save settings</button>
      </form>
    </section>
    ${renderPaymentSettingsCard(user)}
    ${renderMessageSettingsCard(user)}
    <section class="card" id="logo">
      <h2 class="card-title">Business logo</h2>
      <p class="page-lead">PNG, JPEG, or WebP only. Maximum 500 KB. Shown on customer quotes, invoices, and print copies.</p>
      ${user.logo_data_url ? logoImg(user.logo_data_url, user.business_name) : ""}
      <form method="POST" action="/settings/logo" enctype="multipart/form-data" data-logo-form>
        <input type="hidden" name="logo_data" value="" data-logo-data>
        <div class="field"><label for="logo_file">Upload logo</label><input id="logo_file" name="logo" type="file" accept="image/png,image/jpeg,image/webp" data-logo-file></div>
        <button class="btn btn-primary" type="submit">Save logo</button>
      </form>
      ${user.logo_data_url ? `<form method="POST" action="/settings/logo"><input type="hidden" name="remove" value="1"><button class="btn btn-secondary" type="submit">Remove logo</button></form>` : ""}
    </section>
    <section class="card">
      <h2 class="card-title">Saved prices</h2>
      ${items || `<p class="page-lead">Save the prices you reuse so a new estimate is faster.</p>`}
      <form method="POST" action="/settings/saved-items">
        <div class="field"><label for="si_description">Description</label><input id="si_description" name="description" maxlength="160" required></div>
        <div class="field"><label for="si_unit">Unit</label><input id="si_unit" name="unit" maxlength="24" placeholder="hr, sq ft, each"></div>
        <div class="field"><label for="si_price">Price</label><input id="si_price" name="price" required placeholder="150.00"></div>
        <button class="btn btn-secondary btn-full" type="submit">Save price</button>
      </form>
    </section>
    <section class="card">
      <h2 class="card-title">Password</h2>
      <form method="POST" action="/settings/password">
        <div class="field"><label for="current_password">Current password</label><input id="current_password" name="current_password" type="password" required maxlength="128"></div>
        <div class="field"><label for="new_password">New password</label><input id="new_password" name="new_password" type="password" required minlength="8" maxlength="128"></div>
        <button class="btn btn-secondary" type="submit">Change password</button>
      </form>
    </section>
    <section class="card">
      <h2 class="card-title">Recovery code</h2>
      <p class="page-lead">KovaQuote does not send email. A recovery code lets you set a new password if you are locked out. Creating a new code replaces the old one. The code is shown once.</p>
      ${recoveryCode ? `<div class="recovery-code-box"><p>Save this recovery code now.</p><p class="recovery-code num">${escapeHtml(recoveryCode)}</p></div>` : ""}
      <form method="POST" action="/settings/recovery-code"><button class="btn btn-secondary" type="submit">Create a new recovery code</button></form>
    </section>
    <section class="card">
      <h2 class="card-title">Account</h2>
      <p>Signed in as <strong>${escapeHtml(user.email)}</strong></p>
      <p class="page-lead">Plan: ${escapeHtml(user.plan === "monthly" ? "Monthly" : user.plan === "yearly" ? "Yearly" : "Free")}</p>
      ${
        billingReady
          ? `<div class="btn-stack">
              ${user.plan === "free" ? `<form method="POST" action="/billing/checkout"><input type="hidden" name="plan" value="monthly"><button class="btn btn-primary btn-full" type="submit">Upgrade to Monthly · ${monthlyPriceLabel()}</button></form>
              <form method="POST" action="/billing/checkout"><input type="hidden" name="plan" value="yearly"><button class="btn btn-secondary btn-full" type="submit">Upgrade to Yearly · ${yearlyPriceLabel()}</button></form>` : ""}
              ${user.stripe_customer_id ? `<form method="POST" action="/billing/portal"><button class="btn btn-secondary btn-full" type="submit">Manage or cancel subscription</button></form>` : ""}
            </div>`
          : `<p class="page-lead">Checkout is not connected yet. Monthly is ${monthlyPriceLabel()}. Yearly is ${yearlyPriceLabel()}.</p>`
      }
      <div class="btn-stack">
        <a href="/api/export.csv" class="btn btn-secondary">Export CSV</a>
        <form method="POST" action="/logout"><button type="submit" class="btn btn-secondary btn-full">Log out</button></form>
      </div>
    </section>`;
  return layout({ title: "Settings", user, activeNav: "settings", body, narrow: true });
}

export function renderUnpaidInvoicesPage({ user, invoices, baseUrl }) {
  const rows = invoices
    .map((inv) => {
      const shareUrl = baseUrl ? `${baseUrl}/i/${inv.share_token}` : `/i/${inv.share_token}`;
      const balanceCents = invoiceBalanceCents(inv);
      const smsBody = invoiceReminderSmsBody({
        customerName: inv.customer_name,
        docNumber: invoiceDisplayNumber(inv),
        amountLabel: formatCents(inv.total_cents),
        shareUrl,
        businessName: user.business_name,
        depositLabel: inv.deposit_cents ? formatCents(inv.deposit_cents) : "",
        balanceLabel: inv.deposit_cents ? formatCents(balanceCents) : "",
      });
      const smsHref = buildSmsHref(inv.customer_contact, smsBody);
      const sentLabel = invoiceSentAgoLabel(inv);
      const amountBlock = inv.deposit_cents
        ? `<div class="record-amount num">${formatCents(balanceCents)}</div>`
        : `<div class="record-amount num">${formatCents(inv.total_cents)}</div>`;
      const depositNote = inv.deposit_cents
        ? `<div class="record-job">Amount due ${escapeHtml(formatCents(balanceCents))} · Total ${escapeHtml(formatCents(inv.total_cents))} · Deposit ${escapeHtml(formatCents(inv.deposit_cents))} · Balance after deposit ${escapeHtml(formatCents(balanceCents))}</div>`
        : "";
      return `<article class="record-card unpaid-row">
        <div class="record-top">
          <div class="record-customer"><a href="/invoices/${inv.id}">${escapeHtml(inv.customer_name || "Customer")}</a></div>
          ${amountBlock}
        </div>
        <div class="record-job">Invoice #${escapeHtml(invoiceDisplayNumber(inv))}${inv.invoice_kind === "deposit" ? " · Deposit" : inv.invoice_kind === "balance" ? " · Balance" : ""} · ${escapeHtml(sentLabel)}</div>
        ${depositNote}
        ${inv.reminded_at ? `<p class="page-lead">Reminded on ${escapeHtml(formatShortDate(inv.reminded_at, businessDisplayTimeZone(user)))}</p>` : ""}
        ${
          inv.sent_at
            ? `<div class="btn-stack">
          <a class="btn btn-secondary btn-full" href="${escapeHtml(smsHref)}">Remind by text</a>
          <form method="POST" action="/invoices/${inv.id}/reminded"><button class="btn btn-secondary btn-full" type="submit">Mark reminded</button></form>
        </div>
        <p class="page-lead">This opens your own messaging app. You can edit the message before sending. ${escapeHtml(APP_NAME)} does not send the text.</p>`
            : `<div class="btn-stack"><a class="btn btn-secondary btn-full" href="/invoices/${inv.id}">Open invoice to send it</a></div>
        <p class="page-lead">Send the invoice before reminding the customer.</p>`
        }
      </article>`;
    })
    .join("");
  const body = `
    <div class="page-head">
      <a href="/" class="back-link">${icon("arrowLeft", "icon icon-sm")} All work</a>
      <h1>Unpaid invoices</h1>
      <p class="page-lead">Open invoices, oldest first. Paid invoices stay hidden here.</p>
    </div>
    ${rows || `<div class="card empty-state"><h2>No unpaid invoices</h2><p class="page-lead">All caught up. When you convert an approved quote or create a standalone invoice, it appears here until marked paid.</p><a href="/invoices/new" class="btn btn-primary">${icon("plus")}<span>New standalone invoice</span></a></div>`}`;
  return layout({ title: "Unpaid invoices", user, activeNav: "unpaid", body, narrow: true });
}

export function renderAcceptedVersionPage({ user, estimate, record, records, customerDoc }) {
  const snapshot = record.snapshot || {};
  const doc = {
    ...snapshot,
    items: snapshot.items || [],
    business_name: snapshot.business_name || user?.business_name || customerDoc?.business_name,
    doc_number: snapshot.doc_number || estimate?.doc_number || customerDoc?.doc_number,
    timezone: estimate?.timezone || customerDoc?.timezone || user?.timezone || "",
    timezone_confirmed: Boolean(estimate?.timezone_confirmed || customerDoc?.timezone_confirmed || user?.timezone_confirmed),
  };
  const approvalTypeLabel =
    record.approval_type === "change_order" ? "Mid-Job Change Order Approval" : "Initial Quote Approval";
  const revNum = record.revision || snapshot.revision || 1;
  const history = (records || [])
    .map((item) => {
      const href = user
        ? `/estimates/${estimate.id}/approvals/${item.id}`
        : `/e/${customerDoc.share_token}/accepted/${item.id}`;
      const label = item.approval_type === "change_order" ? "Mid-job change" : "Initial quote";
      const active = item.id === record.id ? " · viewing" : "";
      return `<li><a href="${escapeHtml(href)}">${escapeHtml(label)} (Rev ${escapeHtml(String(item.revision || 1))}) — ${escapeHtml(approvalRecordLine(item, businessDisplayTimeZone(doc)))}</a>${active}</li>`;
    })
    .join("");
  const body = `
    <div class="page-head no-print">
      ${user ? `<a href="/estimates/${estimate.id}" class="back-link">${icon("arrowLeft", "icon icon-sm")} Back to Estimate #${escapeHtml(String(doc.doc_number || ""))}</a>` : ""}
      <div class="proof-head-row">
        <div>
          <h1>Approval proof copy</h1>
          <p class="page-lead">Permanent frozen record captured at the exact moment of customer approval.</p>
        </div>
        <button type="button" class="btn btn-primary" data-print>${icon("printer")}<span>Print / Save PDF</span></button>
      </div>
    </div>
    <section class="card proof-meta-card">
      <div class="proof-meta-grid">
        <div><span class="proof-meta-label">Approval reference</span><strong>#APR-${escapeHtml(String(record.id))}</strong></div>
        <div><span class="proof-meta-label">Quote &amp; revision</span><strong>Estimate #${escapeHtml(String(doc.doc_number || ""))} · Rev ${escapeHtml(String(revNum))}</strong></div>
        <div><span class="proof-meta-label">Approval type</span><strong>${escapeHtml(approvalTypeLabel)}</strong></div>
        <div><span class="proof-meta-label">Approved</span><strong>${escapeHtml(approvalRecordLine(record, businessDisplayTimeZone(doc)))}</strong></div>
      </div>
    </section>
    ${
      record.approval_type === "change_order" && record.diff
        ? renderChangeDiffCard(record.diff, {
            heading: "Approved mid-job changes",
            subtext: "Changes approved compared to the prior approved version.",
          })
        : ""
    }
    <article class="doc-card">
      ${logoImg(doc.logo_data_url || user?.logo_data_url, doc.business_name || "")}<div class="doc-kicker">${escapeHtml(doc.business_name || "")}</div>
      <div class="doc-meta">Estimate #${escapeHtml(String(doc.doc_number || ""))} · Rev ${escapeHtml(String(revNum))} · Approved snapshot</div>
      <h2>${escapeHtml(doc.job_title || "Estimate")}</h2>
      <p>Prepared for ${escapeHtml(doc.customer_name || "Customer")}</p>
      ${customerDetailsBlock(doc, { phone: Boolean(user) })}
      ${renderDocumentLines(doc.items)}
      ${totalsBlock(doc, "Approved total")}
      ${validUntilLine(doc.valid_until, user || customerDoc)}
      ${doc.not_included ? `<p>Not included: ${escapeHtml(doc.not_included)}</p>` : ""}
    </article>
    <section class="card proof-sig-card">
      <h2 class="card-title">Signature &amp; approval proof</h2>
      <div class="proof-sig-row">
        <div><span class="proof-meta-label">Signed / approved by</span><strong>${escapeHtml(record.approver_name || "")}</strong></div>
        ${record.signature_typed ? `<div><span class="proof-meta-label">Typed signature</span><div class="sig-preview sig-preview-proof">${escapeHtml(record.signature_typed)}</div></div>` : ""}
      </div>
      ${
        record.signature_drawn
          ? `<div class="proof-drawn-wrap"><span class="proof-meta-label">Drawn signature</span><img class="proof-sig-img" src="${escapeHtml(record.signature_drawn)}" alt="Customer drawn signature"></div>`
          : ""
      }
      ${
        record.acknowledgment_text
          ? `<div class="proof-ack-box"><span class="proof-meta-label">Acknowledgment confirmed</span><p>${escapeHtml(record.acknowledgment_text)}</p></div>`
          : `<p class="page-lead">E-signature was disabled on this quote; customer confirmed approval by name.</p>`
      }
      ${
        user
          ? `<div class="proof-audit-meta">
              <span>Timestamp (${escapeHtml(formatApprovalStamp(record.approved_at, businessDisplayTimeZone(doc)).zone)}): ${escapeHtml(formatApprovalStamp(record.approved_at, businessDisplayTimeZone(doc)).date)} ${escapeHtml(formatApprovalStamp(record.approved_at, businessDisplayTimeZone(doc)).time)}</span>
              ${record.signer_ip ? ` · <span>IP: ${escapeHtml(record.signer_ip)}</span>` : ""}
              ${record.signer_user_agent ? `<div class="proof-ua">Browser: ${escapeHtml(record.signer_user_agent)}</div>` : ""}
            </div>`
          : ""
      }
    </section>
    ${history ? `<section class="card no-print"><h2 class="card-title">Approval record history</h2><ul>${history}</ul></section>` : ""}`;
  if (user) return layout({ title: `Approval Proof #APR-${record.id}`, user, activeNav: "estimates", body, narrow: true });
  return publicLayout({ title: `Approval Proof #APR-${record.id}`, body });
}

export function renderNotFoundPage({ user, customer = false } = {}) {
  const home = customer ? "/welcome" : user ? "/" : "/welcome";
  const body = `
    <div class="card empty-state">
      <h1>Not found</h1>
      <p class="page-lead">That link may be unsent, mistyped, or no longer available.</p>
      <a href="${home}" class="btn btn-primary">Go home</a>
    </div>`;
  if (customer || !user) return publicLayout({ title: "Not found", body });
  return layout({ title: "Not found", user, body, narrow: true });
}

export function renderLimitPage({ user, usage, billingReady = false }) {
  const body = `
    <div class="card empty-state">
      <h1>Free plan limit reached</h1>
      <p class="page-lead">${FREE_PLAN_SHORT}. You have used ${usage.used} of ${usage.limit} this month.</p>
      <p class="page-lead">Upgrade to Pro for unlimited estimates and invoices: ${monthlyPriceLabel()} or ${yearlyPriceLabel()}.</p>
      ${
        billingReady
          ? `<div class="btn-stack">
              <form method="POST" action="/billing/checkout"><input type="hidden" name="plan" value="monthly"><button class="btn btn-primary btn-full" type="submit" data-track="cta_upgrade">Upgrade to Monthly (${monthlyPriceLabel()})</button></form>
              <form method="POST" action="/billing/checkout"><input type="hidden" name="plan" value="yearly"><button class="btn btn-secondary btn-full" type="submit" data-track="cta_upgrade">Upgrade to Yearly (${yearlyPriceLabel()})</button></form>
            </div>`
          : `<div class="btn-stack">
              <a href="/pricing" class="btn btn-primary btn-full" data-track="cta_upgrade">View Pro plans (${monthlyPriceLabel()} or ${yearlyPriceLabel()})</a>
              <a href="/" class="btn btn-secondary btn-full">Back to estimates</a>
            </div>`
      }
    </div>`;
  return layout({ title: "Free plan limit", user, body, narrow: true });
}

function legalShell({ title, user, body }) {
  if (user) return layout({ title, user, body, narrow: true });
  return marketingShell({
    title,
    canonicalPath: title === "Privacy" ? "/privacy" : "/terms",
    body: `<div class="mkt-nav-wrap"><header class="mkt-nav"><a href="/welcome" class="brand-mark">${brandLockup()}</a><nav class="mkt-nav-links"><a href="/help">Help</a><a href="/pricing">Pricing</a><a href="/login">Log in</a></nav></header></div><main class="main-container narrow">${body}</main>${marketingFooter()}`,
  });
}

export function renderTermsPage({ user }) {
  const body = `
    <div class="page-head"><h1>Terms</h1><p class="page-lead">These terms describe how ${escapeHtml(APP_NAME)} works.</p></div>
    <section class="card">
      <p>${escapeHtml(APP_NAME)} is software for writing estimates and invoices. ${FREE_PLAN_SHORT}. Paid plans, when checkout is connected, are Monthly ${monthlyPriceLabel()} and Yearly ${yearlyPriceLabel()} for using the software.</p>
      <p>You are responsible for the estimates, invoices, customer details, and payment instructions you enter. Your customer pays you directly. ${escapeHtml(APP_NAME)} does not process customer invoice payments and does not collect cards or bank details for those payments.</p>
      <p>${escapeHtml(APP_NAME)} does not send texts or emails. Share links open in your own messaging app.</p>
      <p>Keep your password and recovery code safe. The service is provided as-is for running your estimating and invoicing work.</p>
    </section>`;
  return legalShell({ title: "Terms", user, body });
}

export function renderPrivacyPage({ user }) {
  const body = `
    <div class="page-head"><h1>Privacy</h1><p class="page-lead">What ${escapeHtml(APP_NAME)} stores and what it does not do.</p></div>
    <section class="card">
      <p>${escapeHtml(APP_NAME)} stores account details needed to run the service: email, password hash, business name, settings, recovery-code hash, and signup source fields such as campaign tags and referring host.</p>
      <p>It also stores the customers, estimates, invoices, line items, approval records, and payment instructions you enter so you can send share links and keep a status list.</p>
      <p>${escapeHtml(APP_NAME)} does not send texts or emails, does not process customer invoice payments, and does not sell customer lists. Customer share pages are meant for the person who received the link.</p>
      <p>Session cookies keep you signed in. You can export your estimates and invoices from Settings.</p>
    </section>`;
  return legalShell({ title: "Privacy", user, body });
}

export function renderReferralPrompt({ code, dismissible = false, hidden = false } = {}) {
  const clean = String(code || "").trim().toLowerCase();
  if (!/^[a-z0-9]{6,16}$/.test(clean)) return "";
  const link = `https://kovaquote.com/?ref=${clean}&utm_source=referral`;
  const message = `Know another owner who still quotes by text? Send them KovaQuote: ${link}`;
  return `<section class="card referral-share" data-referral-share ${hidden ? "hidden" : ""} aria-label="Share KovaQuote">
    <h2 class="card-title">Share KovaQuote</h2>
    <p class="page-lead" data-referral-message>${escapeHtml(message)}</p>
    <div class="btn-stack">
      <button type="button" class="btn btn-secondary btn-full" data-referral-copy data-referral-link="${escapeHtml(link)}">Copy link</button>
      <button type="button" class="btn btn-secondary btn-full" data-referral-native data-referral-text="${escapeHtml(message)}" hidden>Share</button>
      ${dismissible ? `<button type="button" class="btn btn-secondary btn-full" data-referral-dismiss>Not now</button>` : ""}
    </div>
  </section>`;
}
