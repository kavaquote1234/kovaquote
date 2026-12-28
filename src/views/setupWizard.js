import {
  FREE_ESTIMATE_LIMIT,
  PLAN_MONTHLY_PRICE,
  PLAN_YEARLY_PRICE,
} from "../lib/config.js";
import { formatCents, formatTaxPercent } from "../lib/money.js";
import {
  PAYMENT_METHOD_PRESETS,
  getEffectivePaymentItems,
  paymentMethodsFromUser,
} from "../lib/payments.js";
import { logoImg } from "../lib/logo.js";
import { escapeHtml } from "../lib/security.js";
import { BUSINESS_TIME_ZONES } from "../lib/dates.js";
import { TRADE_STARTER_PRESETS } from "../lib/store.js";
import { icon, layout } from "./html.js";

const STEPS = [
  { num: 1, short: "Profile", title: "Business Profile & Defaults" },
  { num: 2, short: "Payments", title: "Payment Options & Links" },
  { num: 3, short: "Services", title: "Saved Services & Rates" },
  { num: 4, short: "Tour", title: "How KovaQuote Works" },
  { num: 5, short: "All Set", title: "All Set — Ready to Quote" },
];

const TRADE_OPTIONS = [
  "Cleaning",
  "Landscaping",
  "Handyman",
  "Plumbing",
  "Electrical",
  "HVAC",
  "Painting",
  "Pressure Washing",
  "Photography",
  "Tutoring",
  "Repair / Auto",
  "Roofing",
  "Auto Detailing",
  "Junk Removal",
  "General Contracting",
  "General Service",
];


function timezoneOptionsHtml(user, submitted) {
  const chosen = submitted?.timezone || (user?.timezone_confirmed ? user.timezone : "");
  const zones = BUSINESS_TIME_ZONES.slice();
  if (chosen && !zones.some(([id]) => id === chosen)) zones.unshift([chosen, chosen]);
  const blank = '<option value=""' + (chosen ? "" : " selected") + '>Detect from this device</option>';
  return blank + zones.map(([id, label]) => {
    const sel = chosen === id ? " selected" : "";
    return '<option value="' + escapeHtml(id) + '"' + sel + '>' + escapeHtml(label) + '</option>';
  }).join("");
}

function renderStepNav(currentStep, maxStep) {
  const items = STEPS.map((s) => {
    const isCurrent = s.num === currentStep;
    const isDone = s.num < currentStep || s.num < maxStep;
    const cls = isCurrent ? "wizard-step is-current" : isDone ? "wizard-step is-done" : "wizard-step";
    const aria = isCurrent ? ' aria-current="step"' : "";
    const numHtml = isDone && !isCurrent ? icon("check", "icon-xs") : String(s.num);
    return '<a class="' + cls + '" href="/setup?step=' + s.num + '"' + aria + '>' +
      '<span class="wizard-step-num">' + numHtml + '</span>' +
      '<span class="wizard-step-label">' + escapeHtml(s.short) + '</span></a>';
  }).join("");
  return '<nav class="wizard-steps" aria-label="Setup steps">' + items + '</nav>';
}

function renderRecoveryBanner(recoveryCode) {
  if (!recoveryCode) return "";
  const safeCode = escapeHtml(recoveryCode);
  return '<section class="card wizard-recovery-card" aria-label="Account recovery code">' +
    '<div class="wizard-recovery-head"><span class="badge-pill">Account created</span><strong>Save this recovery code before you continue</strong></div>' +
    '<p class="page-lead">KovaQuote does not send password reset emails. Store this one-time code somewhere safe so you can always recover your account.</p>' +
    '<div class="wizard-recovery-row"><code class="recovery-code num">' + safeCode + '</code>' +
    '<button type="button" class="btn btn-secondary btn-sm" data-copy-text="' + safeCode + '">' + icon("copy", "icon-sm") + ' Copy code</button></div></section>';
}

function renderStep1({ user, error = "", submitted = null }) {
  const bizName = submitted?.business_name ?? user.business_name ?? "";
  const bizPhone = submitted?.business_phone ?? user.business_phone ?? "";
  const bizEmail = submitted?.business_email ?? user.business_email ?? "";
  const trade = submitted?.service_trade ?? user.service_trade ?? "";
  const taxPct = submitted?.default_tax_percent !== undefined
    ? submitted.default_tax_percent
    : user.default_tax_bps
      ? formatTaxPercent(user.default_tax_bps)
      : "";
  const expiryDays = submitted?.default_expiry_days ?? String(user.default_expiry_days || 14);
  const terms = submitted?.default_terms ?? user.default_terms ?? "";
  const tradeOptionsHtml = TRADE_OPTIONS.map((opt) => {
    const sel = trade === opt ? " selected" : "";
    return '<option value="' + escapeHtml(opt) + '"' + sel + '>' + escapeHtml(opt) + '</option>';
  }).join("");
  const errHtml = error ? '<div class="alert alert-error" role="alert">' + escapeHtml(error) + '</div>' : "";

  const logoBlock = '<div class="field"><span class="field-label">Business logo (optional)</span>' +
    (user.logo_data_url ? logoImg(user.logo_data_url, user.business_name) : '') +
    '<form method="post" action="/settings/logo" enctype="multipart/form-data" data-logo-form>' +
    '<input type="hidden" name="next" value="setup">' +
    '<input type="hidden" name="logo_data" value="" data-logo-data>' +
    '<input type="file" name="logo" accept="image/png,image/jpeg,image/webp" data-logo-file>' +
    '<button type="submit" class="btn btn-secondary btn-sm">Save logo</button></form>' +
    (user.logo_data_url ? '<form method="post" action="/settings/logo"><input type="hidden" name="next" value="setup"><input type="hidden" name="remove" value="1"><button type="submit" class="btn btn-ghost btn-sm">Remove logo</button></form>' : '') +
    '</div>';
  return logoBlock + '<form method="post" action="/setup/step/1" class="card form-stack wizard-card">' +
    '<div class="wizard-card-head"><span class="wizard-kicker">Step 1 of 5</span>' +
    '<h2 class="section-heading">Business Profile &amp; Quote Defaults</h2>' +
    '<p class="page-lead">Your name, contact info, and defaults automatically appear on every new quote and invoice so you never type them twice.</p></div>' +
    errHtml +
    '<div class="field-grid-2">' +
    '<label class="field"><span class="field-label">Business name *</span>' +
    '<input type="text" name="business_name" required maxlength="120" value="' + escapeHtml(bizName) + '" placeholder="e.g. Ridgeway Lawn &amp; Care"></label>' +
    '<label class="field"><span class="field-label">Trade / service type</span>' +
    '<select name="service_trade"><option value="">Select your trade (optional)</option>' + tradeOptionsHtml + '</select></label></div>' +
    '<div class="field-grid-2">' +
    '<label class="field"><span class="field-label">Business phone</span>' +
    '<input type="tel" name="business_phone" maxlength="40" value="' + escapeHtml(bizPhone) + '" placeholder="(555) 234-5678"></label>' +
    '<label class="field"><span class="field-label">Business email (shown on quotes)</span>' +
    '<input type="email" name="business_email" maxlength="200" value="' + escapeHtml(bizEmail) + '" placeholder="quotes@yourbusiness.com"></label></div>' +
    '<div class="field-grid-2">' +
    '<label class="field"><span class="field-label">Default tax rate (%)</span>' +
    '<input type="number" step="0.001" min="0" max="50" inputmode="decimal" name="default_tax_percent" maxlength="10" value="' + escapeHtml(taxPct) + '" placeholder="0 (leave blank for no tax)"></label>' +
    '<label class="field"><span class="field-label">Default quote expiry (days)</span>' +
    '<input type="number" name="default_expiry_days" min="1" max="365" value="' + escapeHtml(expiryDays) + '" placeholder="14"></label></div>' +
    '<label class="field"><span class="field-label">Time zone</span>' +
    '<select name="timezone" id="setup_timezone" data-detect-timezone>' + timezoneOptionsHtml(user, submitted) + '</select>' +
    '<span class="page-lead">Detected from this device. You can change it here or later in Settings.</span></label>' +
    '<label class="field"><span class="field-label">Default terms or exclusions (optional)</span>' +
    '<textarea name="default_terms" rows="3" maxlength="600" placeholder="e.g. Materials included unless noted. Unforeseen hidden damage quoted separately before work begins.">' + escapeHtml(terms) + '</textarea></label>' +
    '<div class="wizard-actions"><a class="btn btn-ghost" href="/">Skip to dashboard</a>' +
    '<button type="submit" class="btn btn-primary">Save &amp; Continue to Payments ' + icon("arrowRight", "icon-sm") + '</button></div></form>';
}

function renderStep2({ user, error = "", submitted = null }) {
  const existing = getEffectivePaymentItems(paymentMethodsFromUser(user), { includeDisabled: true });
  const rows = [];
  const rowCount = Math.max(3, existing.length);
  for (let i = 0; i < rowCount; i++) {
    const item = existing[i] || null;
    rows.push({
      id: item?.id || ("wiz_" + (i + 1)),
      type: submitted?.["pm_type_" + i] ?? item?.type ?? (i === 0 ? "card_link" : i === 1 ? "venmo" : "zelle"),
      label: submitted?.["pm_label_" + i] ?? item?.label ?? "",
      url: submitted?.["pm_url_" + i] ?? item?.url ?? "",
      instructions: submitted?.["pm_instructions_" + i] ?? item?.instructions ?? "",
      qr_enabled: submitted ? submitted["pm_qr_" + i] === "1" : item ? item.qr_enabled !== false : i < 2,
    });
  }
  const instructions = submitted?.payment_instructions ?? user.payment_instructions ?? "";
  const errHtml = error ? '<div class="alert alert-error" role="alert">' + escapeHtml(error) + '</div>' : "";

  const rowsHtml = rows.map((row, idx) => {
    const opts = PAYMENT_METHOD_PRESETS.map((p) => {
      const sel = row.type === p.type ? " selected" : "";
      return '<option value="' + escapeHtml(p.type) + '"' + sel + '>' + escapeHtml(p.label) + '</option>';
    }).join("");
    const checked = row.qr_enabled ? " checked" : "";
    return '<div class="wizard-pm-row">' +
      '<div class="wizard-pm-row-head"><strong>Payment option ' + (idx + 1) + '</strong>' +
      '<label class="wizard-check-inline"><input type="checkbox" name="pm_qr_' + idx + '" value="1"' + checked + '><span>Show QR code if link provided</span></label></div>' +
      '<div class="field-grid-2">' +
      '<label class="field"><span class="field-label">Method type</span><select name="pm_type_' + idx + '">' + opts + '</select></label>' +
      '<label class="field"><span class="field-label">Display label (optional)</span><input type="text" name="pm_label_' + idx + '" maxlength="60" value="' + escapeHtml(row.label) + '" placeholder="e.g. Pay by Card, Venmo, Zelle, Cash"></label></div>' +
      '<div class="field-grid-2">' +
      '<label class="field"><span class="field-label">Payment link (https://... optional)</span><input type="text" name="pm_url_' + idx + '" maxlength="500" value="' + escapeHtml(row.url) + '" placeholder="https://square.link/... or https://venmo.com/u/..."></label>' +
      '<label class="field"><span class="field-label">Handle or instructions</span><input type="text" name="pm_instructions_' + idx + '" maxlength="200" value="' + escapeHtml(row.instructions) + '" placeholder="@yourshop, pay@yourbiz.com, or check/cash details"></label></div>' +
      '<input type="hidden" name="pm_id_' + idx + '" value="' + escapeHtml(row.id) + '"></div>';
  }).join("");

  return '<form method="post" action="/setup/step/2" class="card form-stack wizard-card">' +
    '<div class="wizard-card-head"><span class="wizard-kicker">Step 2 of 5</span>' +
    '<h2 class="section-heading">Payment Options &amp; Links</h2>' +
    '<p class="page-lead"><strong>0% invoice cut.</strong> Customers pay you directly using any payment link or method you already use &mdash; Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR code, custom URL, check, cash, or bank transfer.</p></div>' +
    errHtml +
    '<div class="wizard-pm-list" data-wizard-pm-list>' + rowsHtml + '<input type="hidden" name="pm_count" value="' + rows.length + '" data-wizard-pm-count></div>' +
    '<button type="button" class="btn btn-secondary" data-wizard-add-pm>+ Add another payment method</button>' +
    '<label class="field"><span class="field-label">General payment note shown on invoices</span>' +
    '<textarea name="payment_instructions" rows="2" maxlength="600" placeholder="e.g. Pay via any link above, or by check, cash, or Zelle (0% fee).">' + escapeHtml(instructions) + '</textarea></label>' +
    '<div class="wizard-actions"><a class="btn btn-secondary" href="/setup?step=1">' + icon("arrowLeft", "icon-sm") + ' Back</a>' +
    '<button type="submit" class="btn btn-primary">Save &amp; Continue to Services ' + icon("arrowRight", "icon-sm") + '</button></div></form>';
}

function renderStep3({ savedItems = [], notice = "", error = "", submitted = null }) {
  const presetBtns = Object.entries(TRADE_STARTER_PRESETS).map(([key, preset]) => {
    return '<form method="post" action="/setup/step/3/preset" class="inline-form">' +
      '<input type="hidden" name="trade" value="' + escapeHtml(key) + '">' +
      '<button type="submit" class="btn btn-secondary btn-sm">+ ' + escapeHtml(preset.label) + '</button></form>';
  }).join("");
  const noticeHtml = notice ? '<div class="alert alert-success" role="status">' + escapeHtml(notice) + '</div>' : "";
  const errHtml = error ? '<div class="alert alert-error" role="alert">' + escapeHtml(error) + '</div>' : "";
  const listHtml = savedItems.length === 0
    ? '<p class="empty-hint">No services saved yet. Tap a trade preset above or add one custom service &mdash; you can always edit or add more in Services later.</p>'
    : '<ul class="wizard-item-ul">' + savedItems.map((item) => {
        const unit = item.unit ? '<span class="muted"> / ' + escapeHtml(item.unit) + '</span>' : "";
        return '<li class="wizard-item-li"><div><strong>' + escapeHtml(item.description) + '</strong>' + unit + '</div>' +
          '<div class="wizard-item-right"><span class="num">' + escapeHtml(formatCents(item.unit_price_cents)) + '</span>' +
          '<form method="post" action="/setup/step/3/delete/' + item.id + '" class="inline-form">' +
          '<button type="submit" class="btn btn-ghost btn-sm" aria-label="Remove ' + escapeHtml(item.description) + '">Remove</button></form></div></li>';
      }).join("") + '</ul>';

  return '<div class="card form-stack wizard-card">' +
    '<div class="wizard-card-head"><span class="wizard-kicker">Step 3 of 5</span>' +
    '<h2 class="section-heading">Saved Services &amp; Standard Rates</h2>' +
    '<p class="page-lead">Save your common jobs once so you can tap them into any quote in seconds. Tap a trade preset below to load starter items immediately, or type your own.</p></div>' +
    noticeHtml + errHtml +
    '<div class="wizard-presets-block"><div class="field-label">One-tap trade starter presets</div>' +
    '<div class="wizard-preset-grid">' + presetBtns + '</div></div>' +
    '<form method="post" action="/setup/step/3/add" class="wizard-add-service">' +
    '<div class="field-label">Or add your own service</div>' +
    '<div class="wizard-service-inputs">' +
    '<input type="text" name="description" required maxlength="160" value="' + escapeHtml(submitted?.description || "") + '" placeholder="Service name (e.g. Standard Lawn Mow)">' +
    '<input type="text" name="unit" maxlength="30" value="' + escapeHtml(submitted?.unit || "") + '" placeholder="Unit (job, hour, visit)">' +
    '<input type="text" inputmode="decimal" name="price" required maxlength="20" value="' + escapeHtml(submitted?.price || "") + '" placeholder="Price (e.g. 85.00)">' +
    '<button type="submit" class="btn btn-secondary">' + icon("plus", "icon-sm") + ' Add</button></div></form>' +
    '<div class="wizard-saved-list"><div class="field-label">Your saved services (' + savedItems.length + ')</div>' + listHtml + '</div>' +
    '<div class="wizard-actions"><a class="btn btn-secondary" href="/setup?step=2">' + icon("arrowLeft", "icon-sm") + ' Back</a>' +
    '<form method="post" action="/setup/step/3/next" class="inline-form">' +
    '<button type="submit" class="btn btn-primary">Continue to Feature Tour ' + icon("arrowRight", "icon-sm") + '</button></form></div></div>';
}

function renderStep4() {
  const cards = [
    {
      num: "01",
      title: "30-second phone quotes",
      text: "Create a clean quote from your phone or desktop using your saved services and defaults. Edit line items, apply discounts or tax, duplicate past quotes, or delete drafts anytime.",
    },
    {
      num: "02",
      title: "1-link customer e-sign",
      text: "Send one private share link by text or email. Your customer reviews, e-signs, or requests changes right in their browser — no app or login required. Both sides automatically get an immutable approval proof copy.",
    },
    {
      num: "03",
      title: "1-tap invoice & 0% invoice cut",
      text: "Turn any approved quote into an invoice with one tap — or create a standalone invoice anytime. Edit, print/PDF, mark paid/unpaid, or delete. Customers pay you directly with 0% invoice cut.",
    },
    {
      num: "04",
      title: "Clear, honest pricing",
      text: "Start on Free with " + FREE_ESTIMATE_LIMIT + " estimates per month — no credit card required. Upgrade to Pro (" + PLAN_MONTHLY_PRICE + "/month or " + PLAN_YEARLY_PRICE + "/year) for unlimited quotes with no activation fees and no mandatory annual contracts.",
    },
  ];
  const cardsHtml = cards.map((c) => {
    return '<article class="wizard-tour-card"><span class="wizard-tour-num num">' + escapeHtml(c.num) + '</span>' +
      '<h3>' + escapeHtml(c.title) + '</h3><p>' + escapeHtml(c.text) + '</p></article>';
  }).join("");
  return '<div class="card form-stack wizard-card">' +
    '<div class="wizard-card-head"><span class="wizard-kicker">Step 4 of 5</span>' +
    '<h2 class="section-heading">How KovaQuote Works</h2>' +
    '<p class="page-lead">Everything you need from first estimate to paid invoice, built to stay fast on your phone.</p></div>' +
    '<div class="wizard-tour-grid">' + cardsHtml + '</div>' +
    '<div class="wizard-actions"><a class="btn btn-secondary" href="/setup?step=3">' + icon("arrowLeft", "icon-sm") + ' Back</a>' +
    '<form method="post" action="/setup/complete" class="inline-form">' +
    '<button type="submit" class="btn btn-primary">Complete Setup &amp; Review ' + icon("check", "icon-sm") + '</button></form></div></div>';
}

function renderStep5({ user, savedItems = [] }) {
  const payItems = getEffectivePaymentItems(paymentMethodsFromUser(user));
  const taxLabel = user.default_tax_bps ? formatTaxPercent(user.default_tax_bps) + "%" : "0% (none)";
  const paySummary = payItems.length > 0
    ? '<ul class="wizard-summary-ul">' + payItems.slice(0, 5).map((m) => {
        const linkNote = m.url ? ' <span class="muted">(link + QR ready)</span>' : "";
        return '<li>' + escapeHtml(m.label || m.type) + linkNote + '</li>';
      }).join("") + '</ul>'
    : '<p class="muted">' + escapeHtml(user.payment_instructions || "Check, cash, or bank transfer.") + '</p>';
  const svcSummary = savedItems.length > 0
    ? '<ul class="wizard-summary-ul">' + savedItems.slice(0, 5).map((it) => {
        return '<li>' + escapeHtml(it.description) + ' &mdash; <span class="num">' + escapeHtml(formatCents(it.unit_price_cents)) + '</span></li>';
      }).join("") + '</ul>'
    : '<p class="muted">No saved services yet &mdash; add them anytime under Services.</p>';

  return '<div class="card form-stack wizard-card wizard-done-card">' +
    '<div class="wizard-card-head"><span class="badge-pill">Setup complete</span>' +
    '<h2 class="section-heading">You&rsquo;re all set, ' + escapeHtml(user.business_name) + '!</h2>' +
    '<p class="page-lead">Your settings are saved and ready for your first quote. You can reopen this setup wizard anytime from Settings or your Dashboard.</p></div>' +
    '<div class="wizard-summary-grid">' +
    '<div class="wizard-summary-box"><div class="wizard-summary-head"><strong>Business Profile &amp; Defaults</strong><a href="/setup?step=1">Edit</a></div>' +
    '<dl class="wizard-dl">' +
    '<div><dt>Business</dt><dd>' + escapeHtml(user.business_name) + '</dd></div>' +
    (user.service_trade ? '<div><dt>Trade</dt><dd>' + escapeHtml(user.service_trade) + '</dd></div>' : "") +
    (user.business_phone ? '<div><dt>Phone</dt><dd>' + escapeHtml(user.business_phone) + '</dd></div>' : "") +
    (user.business_email ? '<div><dt>Email</dt><dd>' + escapeHtml(user.business_email) + '</dd></div>' : "") +
    '<div><dt>Default tax</dt><dd class="num">' + escapeHtml(taxLabel) + '</dd></div>' +
    '<div><dt>Quote expiry</dt><dd class="num">' + escapeHtml(String(user.default_expiry_days || 14)) + ' days</dd></div>' +
    '</dl></div>' +
    '<div class="wizard-summary-box"><div class="wizard-summary-head"><strong>Payment Options (0% cut)</strong><a href="/setup?step=2">Edit</a></div>' + paySummary + '</div>' +
    '<div class="wizard-summary-box"><div class="wizard-summary-head"><strong>Saved Services (' + savedItems.length + ')</strong><a href="/setup?step=3">Edit</a></div>' + svcSummary + '</div>' +
    '</div>' +
    '<div class="wizard-actions wizard-actions-final">' +
    '<a class="btn btn-primary" href="/estimates/new" data-generator-first-quote>' + icon("plus", "icon-sm") + ' Create Your First Quote</a>' +
    '<a class="btn btn-secondary" href="/">Go to Dashboard</a></div></div>';
}

export function renderSetupWizardPage({
  user,
  step = 1,
  savedItems = [],
  notice = "",
  error = "",
  submitted = null,
  recoveryCode = "",
}) {
  const currentStep = Math.max(1, Math.min(5, Number(step) || 1));
  const maxStep = Math.max(currentStep, Number(user?.onboarding_step || 1));
  let stepBody = "";
  if (currentStep === 1) stepBody = renderStep1({ user, error, submitted });
  else if (currentStep === 2) stepBody = renderStep2({ user, error, submitted });
  else if (currentStep === 3) stepBody = renderStep3({ savedItems, notice, error, submitted });
  else if (currentStep === 4) stepBody = renderStep4();
  else stepBody = renderStep5({ user, savedItems });

  const body = '<div class="wizard-shell">' +
    '<div class="wizard-header"><div><h1 class="page-title">Guided Setup &amp; Tour</h1>' +
    '<p class="page-lead">Configure your business once in under 2 minutes &mdash; saved automatically as you go.</p></div></div>' +
    renderRecoveryBanner(recoveryCode) +
    renderStepNav(currentStep, maxStep) +
    '<div class="generator-draft-offer" data-generator-draft-offer hidden><p>Your quote builder draft is saved on this device. You can review it before it uses one of your free estimates.</p><a href="/estimates/new?from=generator">Open your quote builder draft</a></div>' +
    stepBody +
    '</div>';

  return layout({
    title: "Setup Step " + currentStep + " of 5",
    user,
    activeNav: "settings",
    body,
    narrow: true,
  });
}
