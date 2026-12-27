import { marketingShell } from "../marketingShell.js";
import { orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { canonicalBaseUrl, PRICING_OFFER } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";

const MATRIX_SECTIONS = [
  {
    id: "quoting",
    title: "Quoting and customer approval",
    open: true,
    rows: [
      ["Estimates per month", "5 / month", "Unlimited"],
      ["Saved item prices in Settings", "Included", "Included"],
      ["Autosave while typing", "Included", "Included"],
      ["No-account customer approval link", "Included", "Included"],
      ["Timestamped approval snapshot", "Included", "Included"],
      ["Customer change requests and decline", "Included", "Included"],
      ["Print or save customer PDF", "Included", "Included"],
    ],
  },
  {
    id: "invoicing",
    title: "Invoicing and direct payments",
    open: false,
    rows: [
      ["One-tap estimate to invoice", "Included", "Included"],
      ["Payment processing cut", "0%", "0%"],
      ["Any payment option or custom payment link (0% cut)", "Included", "Included"],
      ["Check, cash, and bank transfer notes", "Included", "Included"],
      ["Custom HTTPS payment link", "Included", "Included"],
      ["Manual mark-paid tracking", "Included", "Included"],
    ],
  },
  {
    id: "followup",
    title: "Follow-up, export, and account",
    open: false,
    rows: [
      ["Oldest-first unpaid invoice list", "Included", "Included"],
      ["One-tap SMS send from your number", "Included", "Included"],
      ["One-tap SMS reminder from your number", "Included", "Included"],
      ["CSV export of estimates and invoices", "Included", "Included"],
      ["Recovery-code password reset", "Included", "Included"],
      ["Cancel anytime via Stripe portal", "No billing", "Included"],
    ],
  },
];

const PRICING_FAQS = [
  {
    q: "Do I need a credit card to start?",
    a: "No. The Free plan gives you 5 estimates a month with no card required and no expiration date.",
  },
  {
    q: "Does KovaQuote take a cut of my invoices?",
    a: "No. KovaQuote does not process customer payments and takes 0% of every job. Your customer pays you directly using any payment option or custom payment link you list — Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR code, custom URL, check, cash, or bank transfer.",
  },
  {
    q: "What happens if I hit 5 quotes on the Free plan?",
    a: "Existing quotes and invoices stay live and readable. When you need a sixth quote in the same month, you can upgrade to Unlimited or wait for next month.",
  },
  {
    q: "Can I switch between Monthly and Yearly?",
    a: "Yes. Monthly is $19/month and Yearly is $149/year ($12.42/month, saving $79 a year). You can switch or cancel anytime from billing settings.",
  },
  {
    q: "Do my customers pay anything or need an account?",
    a: "Never. Your customer opens one private link in their phone browser, approves or requests changes, and can print or save a PDF with zero login.",
  },
];

function renderUnlimitedAction({ user, billingReady }) {
  if (!billingReady) {
    return `<p class="pricing-checkout-note mono">Checkout is not connected yet. Start free now.</p>
      <a class="btn btn-secondary btn-sm" href="${user ? "/" : "/signup"}">${user ? "Open workspace" : "Start a free quote"}</a>`;
  }
  if (!user) {
    return `<a class="btn btn-primary btn-sm" href="/signup">Start a free quote</a>
      <p class="pricing-checkout-note"><a class="link-underlined" href="/login?next=/pricing">Sign in to upgrade</a></p>`;
  }
  if (user.plan === "monthly" || user.plan === "yearly") {
    return `<p class="pricing-checkout-note mono">Current plan: ${escapeHtml(user.plan)}.</p>
      <form method="POST" action="/billing/portal"><button class="btn btn-secondary btn-sm" type="submit">Manage billing</button></form>`;
  }
  return `<form method="POST" action="/billing/checkout" data-billing-form>
    <input type="hidden" name="plan" value="monthly" data-billing-plan-input>
    <button class="btn btn-primary btn-sm" type="submit" data-billing-submit>Upgrade to Unlimited ($19/mo)</button>
  </form>`;
}

export function renderMarketingPricingPage({ user = null, billingReady = false, notice = "" } = {}) {
  const base = canonicalBaseUrl();
  const freeCtaHref = user ? "/" : "/signup";
  const freeCtaLabel = user ? "Open workspace" : "Start a free quote";

  const matrixHtml = MATRIX_SECTIONS.map((sec) => {
    const rowsHtml = sec.rows.map(([feat, freeVal, unlimVal]) => `<tr>
      <th scope="row">${escapeHtml(feat)}</th>
      <td>${escapeHtml(freeVal)}</td>
      <td>${escapeHtml(unlimVal)}</td>
    </tr>`).join("");
    return `<details class="matrix-group"${sec.open ? " open" : ""}>
      <summary class="matrix-summary">
        <span class="matrix-summary-title">${escapeHtml(sec.title)}</span>
        <span class="matrix-summary-toggle mono" aria-hidden="true"></span>
      </summary>
      <div class="matrix-table-wrap">
        <table class="matrix-table">
          <thead class="sr-only">
            <tr><th scope="col">Feature</th><th scope="col">Free</th><th scope="col">Unlimited</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </details>`;
  }).join("");

  const faqHtml = PRICING_FAQS.map((item) => `<div class="faq-item">
    <dt class="faq-q">${escapeHtml(item.q)}</dt>
    <dd class="faq-a">${escapeHtml(item.a)}</dd>
  </div>`).join("");

  const noticeHtml = notice
    ? `<div class="pricing-notice" role="status">${escapeHtml(notice)}</div>`
    : "";

  const bodyHtml = `
    <section class="pricing-intro band-paper" aria-labelledby="pricing-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <span>Pricing</span>
        </nav>
        <div class="pricing-head-grid">
          <div>
            <h1 id="pricing-heading" class="display-h1 pricing-title">Two plans. Zero payment cut.</h1>
            <p class="lead pricing-lead">${escapeHtml(PRICING_OFFER)} Free is for solo operators testing the workflow or quoting under five jobs a month. Unlimited is for steady crews sending bids every week.</p>
            <p class="pricing-pay-truth">Your customer pays you directly. KovaQuote does not process customer payments and does not collect customer cards.</p>
            ${noticeHtml}
          </div>
          <div class="billing-switch-wrap">
            <span class="eyebrow">Billing cadence</span>
            <div class="billing-switch" role="group" aria-label="Billing period" data-billing-switch>
              <button type="button" class="billing-opt is-active" data-billing-opt="monthly" aria-pressed="true">Monthly</button>
              <span class="billing-sep mono" aria-hidden="true">/</span>
              <button type="button" class="billing-opt" data-billing-opt="yearly" aria-pressed="false">Yearly <span class="mono billing-save">save $79</span></button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="pricing-table-band band-raised" aria-label="Plan comparison">
      <div class="pricing-table-bleed">
        <table class="plan-table">
          <thead>
            <tr>
              <th scope="col" class="plan-col-label">Plan</th>
              <th scope="col" class="plan-col-free">
                <span class="plan-code mono">FREE</span>
                <span class="plan-price"><span class="mono">$0</span><span class="plan-period"> forever</span></span>
                <span class="plan-not-for">Who this is not for: crews sending more than 5 quotes a month.</span>
              </th>
              <th scope="col" class="plan-col-unlim">
                <span class="plan-code mono">UNLIMITED</span>
                <span class="plan-price" data-price-monthly><span class="mono">$19</span><span class="plan-period"> / month</span><span class="plan-alt mono">or $149 / year ($12.42/mo)</span></span>
                <span class="plan-price" data-price-yearly hidden><span class="mono">$149</span><span class="plan-period"> / year</span><span class="plan-alt mono">$12.42/month &middot; or $19 / month</span></span>
                <span class="plan-not-for">Who this is not for: shops that only quote a few jobs a season.</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Monthly quote volume</th>
              <td>5 estimates per month</td>
              <td>Unlimited estimates and invoices</td>
            </tr>
            <tr>
              <th scope="row">Customer approval</th>
              <td>One link, zero customer login</td>
              <td>One link, zero customer login</td>
            </tr>
            <tr>
              <th scope="row">Payment processing cut</th>
              <td class="mono">0% (direct to you)</td>
              <td class="mono">0% (direct to you)</td>
            </tr>
            <tr>
              <th scope="row">Follow-up and unpaid list</th>
              <td>Oldest-first list, 1-tap SMS</td>
              <td>Oldest-first list, 1-tap SMS</td>
            </tr>
            <tr>
              <th scope="row">Data export</th>
              <td>Full CSV + PDF anytime</td>
              <td>Full CSV + PDF anytime</td>
            </tr>
            <tr class="plan-cta-row">
              <th scope="row">Action</th>
              <td><a class="btn btn-primary btn-sm" href="${freeCtaHref}">${freeCtaLabel}</a></td>
              <td>${renderUnlimitedAction({ user, billingReady })}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="matrix-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Full breakdown</p>
          <h2 id="matrix-heading" class="display-h2">Every shipped feature, side by side.</h2>
        </div>
        <div class="matrix-stack">${matrixHtml}</div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="faq-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Pricing questions</p>
          <h2 id="faq-heading" class="display-h2">Straight answers before you sign up.</h2>
        </div>
        <dl class="faq-dl">${faqHtml}</dl>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="cancel-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">Cancel and export terms</p>
          <h2 id="cancel-heading" class="display-h2 cancel-title">Leave anytime. Take every record with you.</h2>
          <p class="cancel-body">Cancel Unlimited in one click from billing settings with zero cancellation fee and no phone call. Your workspace drops back to the Free tier at period end, and every quote and invoice exports cleanly to CSV whenever you want.</p>
        </div>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="pricing-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="pricing-close-heading" class="display-h2 close-title">Send your first five quotes free.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="btn btn-secondary" href="/how-it-works">See how it works</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "KovaQuote pricing — Free or $19/mo unlimited quoting",
    description: "Free for 5 estimates a month forever, or Unlimited for $19/month ($149/year). Zero payment fees, no card to start, cancel anytime with full CSV export.",
    canonicalPath: "/pricing",
    currentPath: "/pricing",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Pricing", path: "/pricing" },
      ], base),
      {
        "@context": "https://schema.org",
        "@type": "Product",
        name: "KovaQuote",
        description: "Phone-first quoting and zero-fee invoicing software for small service businesses.",
        brand: { "@type": "Brand", name: "KovaQuote" },
        offers: [
          { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${base}/signup` },
          { "@type": "Offer", name: "Unlimited Monthly", price: "19", priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${base}/pricing` },
          { "@type": "Offer", name: "Unlimited Yearly", price: "149", priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${base}/pricing` },
        ],
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: PRICING_FAQS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  });
}
