import { marketingShell } from "../marketingShell.js";
import { screenPicture, orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { SEO_COMPARE_PAGES } from "./seoContent.js";
import { canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";

const CASE_STUDIES = {
  "plumbing-owner": {
    slug: "plumbing-owner",
    trade: "Plumbing",
    title: "Residential plumbing workflow",
    metaTitle: "Plumbing workflow — KovaQuote",
    metaDesc: "A sample plumbing workflow in KovaQuote: quote water heaters and service calls on site, get a signed approval from one text link, and invoice with 0% payment fees.",
    eyebrow: "Workflow example 01 / Plumbing",
    proofSummary: "Water heaters, valves, and service calls quoted in the basement and signed before the work starts.",
    proofQuote: "The quote is built on site, sent as one text link, and approved with a typed name. One tap then turns the approved quote into an invoice.",
    proofResult: "Workflow example built from the steps in KovaQuote.",
    workflow: [
      ["01", "Price in the basement", "Saved parts and labor rates let the tech build a water-heater or valve quote in four minutes before leaving."],
      ["02", "Signed before cutting pipe", "Homeowner taps Approve estimate from one text link with no login, locking a timestamped scope."],
      ["03", "Direct payout via any method", "One tap converts the approved bid to an invoice with any payment link or method and a 0% processing cut."],
    ],
  },
  "exterior-crew": {
    slug: "exterior-crew",
    trade: "Exterior and cleaning",
    title: "Exterior washing and gutter crew workflow",
    metaTitle: "Exterior crew workflow — KovaQuote",
    metaDesc: "A sample exterior washing and gutter workflow in KovaQuote: measure and quote on site, send from your own number, and track unpaid invoices oldest first.",
    eyebrow: "Workflow example 02 / Exterior crew",
    proofSummary: "Soft-wash and gutter bids measured and priced on the property, then sent from your own number.",
    proofQuote: "The bid is priced while walking the property and sent from your own texting app. Approved work becomes an invoice, and unpaid invoices are listed oldest first.",
    proofResult: "Workflow example built from the steps in KovaQuote.",
    workflow: [
      ["01", "Measure once, quote on site", "Square-footage soft-wash and gutter lines calculate automatically with tax while walking the property."],
      ["02", "Send from your real number", "Tap send to open your texting app with the private quote link ready for the homeowner."],
      ["03", "Friday unpaid sweep", "Oldest-first unpaid queue surfaces open jobs so one-tap SMS reminders clear receivables fast."],
    ],
  },
};

export function renderCustomersHubPage() {
  const base = canonicalBaseUrl();
  const rows = Object.values(CASE_STUDIES).map((cs, i) => `<li class="trade-row">
    <a class="trade-link" href="/customers/${cs.slug}">
      <span class="trade-num mono">0${i + 1}</span>
      <span class="trade-name">${escapeHtml(cs.trade)}</span>
      <span class="trade-detail">${escapeHtml(cs.proofSummary)}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="cust-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>Customers</span>
        </nav>
        <h1 id="cust-heading" class="hiw-statement">How small crews quote, get approved, and get paid.</h1>
        <p class="lead hiw-lead">Two sample trade workflows, written as the steps inside KovaQuote.</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="cust-proof-heading">
      <div class="container">
        <p class="eyebrow" id="cust-proof-heading">The same steps in every trade</p>
        <div class="limits-grid limits-grid-3 simple-grid">
          <div class="limit-item">
            <h3 class="limit-title">Quote on site</h3>
            <p class="limit-body">Add labor, parts, and quantities on your phone while the job is in front of you.</p>
          </div>
          <div class="limit-item">
            <h3 class="limit-title">Text one link</h3>
            <p class="limit-body">Send opens your own texting app with the quote link ready. The customer approves with a typed name and no login.</p>
          </div>
          <div class="limit-item">
            <h3 class="limit-title">Invoice in one tap</h3>
            <p class="limit-body">Copy the approved lines onto an invoice that lists your own payment methods. KovaQuote takes 0% of the payment.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="cust-cases-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Workflow examples</p>
          <h2 id="cust-cases-heading" class="display-h2">How small service crews run KovaQuote.</h2>
        </div>
        <ul class="trade-list">${rows}</ul>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="cust-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="cust-close-heading" class="display-h2 close-title">Test the workflow on your next five jobs.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="btn btn-secondary" href="/pricing">See pricing</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Customer stories — KovaQuote",
    description: "See how solo and small businesses quote on site, get signed approvals, and collect 0%-fee invoices with KovaQuote. Free for 5 quotes a month.",
    canonicalPath: "/customers",
    currentPath: "/customers",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Customers", path: "/customers" },
      ], base),
    ],
  });
}

export function renderCaseStudyPage(slug) {
  const cs = CASE_STUDIES[slug];
  if (!cs) return null;
  const base = canonicalBaseUrl();
  const stepsHtml = cs.workflow.map(([num, title, body]) => `<li class="trade-row trade-static-row">
    <span class="trade-num mono">${num}</span>
    <span class="trade-name">${escapeHtml(title)}</span>
    <span class="trade-detail">${escapeHtml(body)}</span>
  </li>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="cs-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/customers">Customers</a><span aria-hidden="true">/</span>
          <span>${escapeHtml(cs.trade)}</span>
        </nav>
        <p class="eyebrow">${escapeHtml(cs.eyebrow)}</p>
        <h1 id="cs-heading" class="hiw-statement ind-ex-heading">${escapeHtml(cs.title)}</h1>
        <p class="lead cs-proof-slot">${escapeHtml(cs.proofSummary)}</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="cs-flow-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Sample workflow</p>
          <h2 id="cs-flow-heading" class="display-h2">Three steps on the job site.</h2>
        </div>
        <ul class="trade-list">${stepsHtml}</ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="cs-outcome-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow" id="cs-outcome-heading">How it fits together</p>
          <p class="cs-quote-slot">${escapeHtml(cs.proofQuote)}</p>
          <p class="cancel-body mono">${escapeHtml(cs.proofResult)}</p>
        </div>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="cs-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="cs-close-heading" class="display-h2 close-title">Run the same flow on your next five jobs.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="link-underlined" href="/customers">Back to trade workflows</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: cs.metaTitle,
    description: cs.metaDesc,
    canonicalPath: `/customers/${cs.slug}`,
    currentPath: "/customers",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Customers", path: "/customers" },
        { name: cs.trade, path: `/customers/${cs.slug}` },
      ], base),
    ],
  });
}

export function renderSwitchPage() {
  const base = canonicalBaseUrl();
  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="switch-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>Switch</span>
        </nav>
        <h1 id="switch-heading" class="hiw-statement">Switch from paper, spreadsheets, Jobber, or Joist in 15 minutes.</h1>
        <p class="lead hiw-lead">No migration consultants and no downtime. Keep your old records where they sit and send your next five quotes free.</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="switch-steps-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">15-minute timeline</p>
          <h2 id="switch-steps-heading" class="display-h2">Three steps before your next call.</h2>
        </div>
        <ul class="trade-list">
          <li class="trade-row trade-static-row">
            <span class="trade-num mono">01</span>
            <span class="trade-name">Grab your top 10 items</span>
            <span class="trade-detail">Pull the ten services, labor rates, or material lines you quote every week from your old app or pad.</span>
          </li>
          <li class="trade-row trade-static-row">
            <span class="trade-num mono">02</span>
            <span class="trade-name">Save them in Settings</span>
            <span class="trade-detail">Add your business name, direct payment methods (Venmo, Zelle, check, bank transfer), and those ten saved prices.</span>
          </li>
          <li class="trade-row trade-static-row">
            <span class="trade-num mono">03</span>
            <span class="trade-name">Send 5 jobs free</span>
            <span class="trade-detail">Test the full quote, customer approval, and 1-tap invoice flow on five live jobs before paying a dollar.</span>
          </li>
        </ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="switch-scope-heading">
      <div class="container">
        <div class="focus-block limits-box">
          <p class="eyebrow">What moves and what stays</p>
          <h2 id="switch-scope-heading" class="display-h2 limits-heading">Clean handoff, zero surprises.</h2>
          <div class="limits-grid">
            <div class="limit-item">
              <h3 class="limit-title">Moves into KovaQuote</h3>
              <p class="limit-body">Your business name, saved service prices, direct payment instructions, new estimates, signed approvals, and unpaid invoice tracking.</p>
            </div>
            <div class="limit-item">
              <h3 class="limit-title">Stays in your existing tools</h3>
              <p class="limit-body">Your calendar, route map, payroll, and accounting ledger stay untouched. Export KovaQuote records to CSV anytime.</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="switch-compare-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Side-by-side</p>
          <h2 id="switch-compare-heading" class="display-h2">Compare before you move.</h2>
        </div>
        <ul class="trade-list">
          <li class="trade-row">
            <a class="trade-link" href="/compare/jobber">
              <span class="trade-num mono">01</span>
              <span class="trade-name">Compare Jobber</span>
              <span class="trade-detail">Jobber Core ($49/mo + 2.9% card fees) vs KovaQuote (Free or $19/mo + 0% direct pay).</span>
              <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
            </a>
          </li>
          <li class="trade-row">
            <a class="trade-link" href="/compare/joist">
              <span class="trade-num mono">02</span>
              <span class="trade-name">Compare Joist</span>
              <span class="trade-detail">Joist ($10–$100/mo across Basics, Pro, Elite, and Run; no free tier) vs KovaQuote (permanent 5-quote Free tier, $19/mo Unlimited).</span>
              <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
            </a>
          </li>
          ${SEO_COMPARE_PAGES.map(
            (p, idx) => `<li class="trade-row">
            <a class="trade-link" href="${escapeHtml(p.path)}">
              <span class="trade-num mono">${String(idx + 3).padStart(2, "0")}</span>
              <span class="trade-name">${escapeHtml(p.h1)}</span>
              <span class="trade-detail">${escapeHtml(p.metaDescription)}</span>
              <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
            </a>
          </li>`,
          ).join("")}
        </ul>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="switch-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="switch-close-heading" class="display-h2 close-title">Set up your account in two minutes.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="btn btn-secondary" href="/pricing">See pricing</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Switch to KovaQuote in 15 minutes",
    description: "Move off paper pads, spreadsheets, Jobber, or Joist in 15 minutes. Save your top 10 line items and send 5 live quotes free with no card.",
    canonicalPath: "/switch",
    currentPath: "/switch",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Switch", path: "/switch" },
      ], base),
    ],
  });
}

const COMPARISONS = {
  jobber: {
    slug: "jobber",
    competitor: "Jobber",
    metaTitle: "KovaQuote vs Jobber — 2026 pricing and fit comparison",
    metaDesc: "Compare KovaQuote ($0 free tier, $19/mo Unlimited, 0% direct pay) against Jobber Core ($49/mo + 2.9% card fees). See which fits your crew.",
    eyebrow: "Compare / Jobber (Dec 2026)",
    h1: "KovaQuote vs Jobber for small service crews.",
    lead: "Jobber is a full field-service dispatch suite starting at $49/month month-to-month. KovaQuote does phone quoting, written sign-off, and 0%-fee invoicing for $0 or $19/month.",
    rows: [
      ["Permanent free tier", "5 estimates / month ($0)", "None (14-day trial only)"],
      ["Monthly price (1 user)", "$19 / month Unlimited", "$49 / month (Core monthly)"],
      ["Yearly price", "$149 / year ($12.42/mo)", "$29 / month billed annually ($348/yr)"],
      ["Invoice payment cut", "0% (any payment link or method)", "2.9% + 30c standard card processing"],
      ["Customer approval login", "No login required", "Client Hub link / portal"],
      ["Scheduling and GPS dispatch", "Not included (keep your calendar)", "Included on higher plans"],
      ["CSV data export", "Included on Free and Unlimited", "Included"],
    ],
    themTitle: "When Jobber is the better fit",
    themPoints: [
      "You run 15+ trucks and need multi-crew route optimization and GPS dispatch.",
      "You want a bundled CRM with recurring contract scheduling and automated client emails.",
      "You prefer built-in credit card processing and are fine paying 2.9% + 30c per job.",
    ],
    usTitle: "When KovaQuote is the better fit",
    usPoints: [
      "You run a solo or small business and do not need huge dispatch software.",
      "You want to quote a job in four minutes on your phone and text one link from your own number.",
      "You get paid by check, Zelle, Venmo, Cash App, or bank transfer and refuse to lose 3% per invoice.",
    ],
    otherSlug: "joist",
    otherName: "Joist",
  },
  joist: {
    slug: "joist",
    competitor: "Joist",
    metaTitle: "KovaQuote vs Joist — 2026 pricing and fit comparison",
    metaDesc: "Compare KovaQuote (permanent 5-quote Free tier, $19/mo Unlimited, 0% direct pay) against Joist ($10/mo Basics up to $100/mo Run; no free plan). Honest side-by-side.",
    eyebrow: "Compare / Joist (Dec 2026)",
    h1: "KovaQuote vs Joist for independent contractors.",
    lead: "Joist dropped its free tier and charges from $10/month for Basics up to $100/month regular for Run (with Pro and Elite in between). KovaQuote keeps a permanent 5-estimate Free plan and flat $19/month Unlimited pricing with 0% payment fees.",
    rows: [
      ["Permanent free tier", "5 estimates / month ($0)", "No free tier (removed)"],
      ["Entry paid plan", "Unlimited at $19 / month", "Basics at $10 / mo (capped at 5 docs)"],
      ["Higher tiers (monthly)", "$19 / month (all features)", "Pro ($17/mo), Elite ($32/mo), Run ($100/mo regular)"],
      ["Yearly Unlimited", "$149 / year ($12.42/mo)", "Higher on Elite tier"],
      ["Invoice payment cut", "0% (any payment link or method)", "Optional card processing fees apply"],
      ["Customer approval login", "No login required", "Link approval"],
      ["Full CSV export", "Included on Free and Unlimited", "Varies by tier"],
    ],
    themTitle: "When Joist is the better fit",
    themPoints: [
      "You already rely on Joist consumer financing or built-in QuickBooks sync on Elite.",
      "You want native iOS/Android app-store downloads rather than a fast mobile web workspace.",
      "You need photo markup attachments inside every estimate PDF.",
    ],
    usTitle: "When KovaQuote is the better fit",
    usPoints: [
      "You want a real Free tier for up to 5 quotes a month with zero credit card required.",
      "You want one flat Unlimited price ($19/mo or $149/yr) without feature gates between Pro and Elite.",
      "You want 1-tap SMS reminders from your own number and 0%-fee direct payments.",
    ],
    otherSlug: "jobber",
    otherName: "Jobber",
  },
};

export function renderComparePage(slug) {
  const cmp = COMPARISONS[slug];
  if (!cmp) return null;
  const base = canonicalBaseUrl();
  const rowsHtml = cmp.rows.map(([label, us, them]) => `<tr>
    <th scope="row">${escapeHtml(label)}</th>
    <td>${escapeHtml(us)}</td>
    <td>${escapeHtml(them)}</td>
  </tr>`).join("");
  const themList = cmp.themPoints.map((p) => `<li>${escapeHtml(p)}</li>`).join("");
  const usList = cmp.usPoints.map((p) => `<li>${escapeHtml(p)}</li>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="cmp-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/switch">Switch</a><span aria-hidden="true">/</span>
          <span>vs ${escapeHtml(cmp.competitor)}</span>
        </nav>
        <p class="eyebrow">${escapeHtml(cmp.eyebrow)}</p>
        <h1 id="cmp-heading" class="hiw-statement ind-ex-heading">${escapeHtml(cmp.h1)}</h1>
        <p class="lead hiw-lead">${escapeHtml(cmp.lead)}</p>
      </div>
    </section>

    <section class="pricing-table-band band-raised" aria-label="Side-by-side comparison">
      <div class="pricing-table-bleed">
        <table class="plan-table">
          <thead>
            <tr>
              <th scope="col" class="plan-col-label">Category</th>
              <th scope="col" class="plan-col-free"><span class="plan-code mono">KOVAQUOTE</span></th>
              <th scope="col" class="plan-col-unlim"><span class="plan-code mono">${escapeHtml(cmp.competitor.toUpperCase())}</span></th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="fit-heading">
      <div class="container">
        <div class="focus-block limits-box">
          <p class="eyebrow">Honest fit check</p>
          <h2 id="fit-heading" class="display-h2 limits-heading">Pick the tool that matches your crew size.</h2>
          <div class="limits-grid">
            <div class="limit-item">
              <h3 class="limit-title">${escapeHtml(cmp.themTitle)}</h3>
              <ul class="fit-list">${themList}</ul>
            </div>
            <div class="limit-item">
              <h3 class="limit-title">${escapeHtml(cmp.usTitle)}</h3>
              <ul class="fit-list">${usList}</ul>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="cmp-more-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">More comparisons</p>
          <h2 id="cmp-more-heading" class="display-h2">Compare other estimating and invoicing apps</h2>
        </div>
        <ul class="trade-list">
          <li class="trade-row"><a class="trade-link" href="/compare/${cmp.otherSlug}">
            <span class="trade-num mono">01</span>
            <span class="trade-name">Compare ${escapeHtml(cmp.otherName)}</span>
            <span class="trade-detail">Side-by-side pricing and fit check against ${escapeHtml(cmp.otherName)}.</span>
            <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
          </a></li>
          ${SEO_COMPARE_PAGES.map(
            (p, idx) => `<li class="trade-row"><a class="trade-link" href="${escapeHtml(p.path)}">
              <span class="trade-num mono">${String(idx + 2).padStart(2, "0")}</span>
              <span class="trade-name">${escapeHtml(p.h1)}</span>
              <span class="trade-detail">${escapeHtml(p.metaDescription)}</span>
              <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
            </a></li>`,
          ).join("")}
        </ul>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="cmp-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="cmp-close-heading" class="display-h2 close-title">Try KovaQuote on five real jobs before you cancel anything.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="link-underlined" href="/compare/${cmp.otherSlug}">Also compare ${escapeHtml(cmp.otherName)}</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: cmp.metaTitle,
    description: cmp.metaDesc,
    canonicalPath: `/compare/${cmp.slug}`,
    currentPath: `/compare/${cmp.slug}`,
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Switch", path: "/switch" },
        { name: `Compare ${cmp.competitor}`, path: `/compare/${cmp.slug}` },
      ], base),
    ],
  });
}
