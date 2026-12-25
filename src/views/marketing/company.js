import { marketingShell } from "../marketingShell.js";
import { orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";

const TEMPLATES = [
  {
    num: "01",
    slug: "plumbing",
    name: "Plumbing quote template",
    trade: "Plumbing",
    summary: "Water heater replacement, pan, expansion tank, valve swap, and disposal haul-away.",
    metaTitle: "Plumbing quote template — KovaQuote",
    metaDesc: "Reusable residential plumbing estimate template with line items, units, exclusions, and valid-until terms. Start quoting free on your phone.",
    rows: [
      ["50-gal gas water heater supply and install", "1", "unit", "$1,850.00"],
      ["Drain pan, expansion tank, brass ball shutoff", "1", "kit", "$265.00"],
      ["Old unit drain, removal, and haul-away", "1", "job", "$145.00"],
      ["Tax (7.5%)", "—", "—", "$169.50"],
    ],
    total: "$2,429.50",
    scopeNotes: "Includes standard venting reconnection, cold-water flex line, and leak check on completion.",
    exclusions: "Excludes drywall patching, flue relocation, or code-required gas line resizing if discovered after drain-down.",
    validUntil: "Valid for 14 days from issue date.",
  },
  {
    num: "02",
    slug: "electrical",
    name: "Electrical quote template",
    trade: "Electrical",
    summary: "Level 2 EV charger circuit with 50A breaker, copper run, and permit allowance.",
    metaTitle: "Electrical quote template — KovaQuote",
    metaDesc: "Reusable electrical estimate template with breaker, wire run, permit allowance, exclusions, and valid-until terms. Quote free on your phone.",
    rows: [
      ["50A two-pole breaker and wall charger mount", "1", "circuit", "$640.00"],
      ["6/3 copper NM-B run (unfinished basement)", "45", "ft", "$315.00"],
      ["Load calculation, permit filing, inspection", "1", "permit", "$225.00"],
      ["Material tax (7.5%)", "—", "—", "$41.25"],
    ],
    total: "$1,221.25",
    scopeNotes: "Assumes open breaker space in existing 200A main panel and clear basement access.",
    exclusions: "Excludes drywall repair, painting, trenching, or utility service upgrade.",
    validUntil: "Valid for 10 days due to copper and breaker pricing.",
  },
  {
    num: "03",
    slug: "hvac",
    name: "HVAC quote template",
    trade: "HVAC",
    summary: "3-ton condenser and matched evaporator coil replacement with EPA recovery.",
    metaTitle: "HVAC quote template — KovaQuote",
    metaDesc: "Reusable HVAC estimate template for condenser and coil replacements with line items, exclusions, and valid-until terms. Start free on your phone.",
    rows: [
      ["3-ton 15 SEER2 condenser and matched coil", "1", "system", "$4,650.00"],
      ["Line-set flush, filter drier, pad, whip, startup", "1", "install", "$1,480.00"],
      ["EPA refrigerant recovery and unit disposal", "1", "unit", "$240.00"],
      ["Tax (7.5%)", "—", "—", "$477.75"],
    ],
    total: "$6,847.75",
    scopeNotes: "Includes static pressure check, temperature split test, and manufacturer warranty registration.",
    exclusions: "Excludes main electrical disconnect upgrade, crane lift, or ductwork replacement.",
    validUntil: "Valid for 14 days subject to distributor stock.",
  },
  {
    num: "04",
    slug: "landscaping",
    name: "Landscaping quote template",
    trade: "Landscaping",
    summary: "Spring bed cleanup, deep spade edging, 8 cubic yards hardwood mulch, and dump fee.",
    metaTitle: "Landscaping quote template — KovaQuote",
    metaDesc: "Reusable landscaping quote template for cleanups, mulch by the yard, edging, and haul-away with clear exclusions. Start quoting free.",
    rows: [
      ["Shrub pruning, weeding, and spade edging", "6", "crew hrs", "$540.00"],
      ["Double-shredded hardwood mulch installed", "8", "cu yds", "$920.00"],
      ["Green-waste loading and dump disposal", "1", "load", "$135.00"],
      ["Tax (7.5%)", "—", "—", "$119.63"],
    ],
    total: "$1,714.63",
    scopeNotes: "Covers front and side foundation beds; leaves and trimmings blown clean from walks and drive.",
    exclusions: "Excludes irrigation head repairs, tree removal, or back fence-line clearing unless added.",
    validUntil: "Valid for 21 days from walkthrough date.",
  },
];

export function renderAboutPage() {
  const base = canonicalBaseUrl();
  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="about-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>About</span>
        </nav>
        <h1 id="about-heading" class="hiw-statement">Built for solo and small businesses who quote from the truck.</h1>
        <p class="lead hiw-lead">You do not need huge, bloated office software for a small business. KovaQuote stays simple, easy to use on a phone, and takes 0% of every invoice.</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="about-why-heading">
      <div class="container">
        <div class="problem-col">
          <p class="eyebrow" id="about-why-heading">Why KovaQuote exists</p>
          <p class="problem-p">Owner-operators lose good jobs because quoting at 8 p.m. is too late. They also lose thousands a year when software forces every check through a 2.9% card gateway.</p>
          <p class="problem-p">KovaQuote does four things cleanly on a phone: line-item quotes, no-login customer approvals, 1-tap zero-fee invoices, and oldest-first SMS follow-up from your own number.</p>
          <p class="problem-p">Everything else stays out of your way. Keep the calendar and accounting setup you already trust.</p>
        </div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="origin-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow" id="origin-heading">Built for small crews</p>
          <div class="origin-copy">
            <p class="problem-p">KovaQuote is built for solo and small service businesses that are tired of bloated enterprise software.</p>
            <p class="problem-p">Most crews need a few things done well: a clear quote, a signed approval, and a paid invoice.</p>
            <p class="problem-p">So KovaQuote keeps a short set of fast, clean tools that work from the truck on any phone.</p>
            <p class="problem-p">There is no long setup and no training course. You sign up and send your first quote.</p>
          </div>
          <div class="customer-quote-meta">
            <div class="customer-meta-text">
              <span class="mono t-muted">Direct support: <a class="link-underlined" href="mailto:kovaquoteapp@gmail.com">kovaquoteapp@gmail.com</a></span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="about-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="about-close-heading" class="display-h2 close-title">Test KovaQuote on your next five jobs.</h2>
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
    title: "About KovaQuote — Phone quoting for small service crews",
    description: "Why KovaQuote exists: fast 4-minute phone quotes, written no-login approvals, and 0%-fee direct invoices for solo and small service businesses.",
    canonicalPath: "/about",
    currentPath: "/about",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "About", path: "/about" },
      ], base),
    ],
  });
}

export function renderQuoteTemplatesHubPage() {
  const base = canonicalBaseUrl();
  const rows = TEMPLATES.map((t) => `<li class="trade-row">
    <a class="trade-link" href="/quote-templates/${t.slug}">
      <span class="trade-num mono">${t.num}</span>
      <span class="trade-name">${t.trade}</span>
      <span class="trade-detail">${t.summary}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="qt-hub-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>Quote templates</span>
        </nav>
        <h1 id="qt-hub-heading" class="hiw-statement">Reusable trade quote templates built for phone bids.</h1>
        <p class="lead hiw-lead">Copy the line-item structure, scope notes, exclusions, and valid-until terms straight into your KovaQuote account.</p>
      </div>
    </section>

    <section class="band band-raised" aria-label="Template directory">
      <div class="container">
        <ul class="trade-list">${rows}</ul>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="qt-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="qt-close-heading" class="display-h2 close-title">Save your own line items once and reuse them on every job.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="link-underlined" href="/how-it-works">See how it works</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Trade quote templates — Plumbing, electrical, HVAC, landscaping",
    description: "4 reusable service quote templates with line items, quantities, exclusions, and valid-until terms. Use any layout free in KovaQuote.",
    canonicalPath: "/quote-templates",
    currentPath: "/quote-templates",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Quote templates", path: "/quote-templates" },
      ], base),
    ],
  });
}

export function renderQuoteTemplatePage(slug) {
  const tpl = TEMPLATES.find((t) => t.slug === slug);
  if (!tpl) return null;
  const base = canonicalBaseUrl();
  const rowsHtml = tpl.rows.map(([item, qty, unit, amt]) => `<tr>
    <td>${escapeHtml(item)}</td>
    <td class="mono">${escapeHtml(qty)}</td>
    <td class="mono">${escapeHtml(unit)}</td>
    <td class="mono num-col">${escapeHtml(amt)}</td>
  </tr>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="qt-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/quote-templates">Quote templates</a><span aria-hidden="true">/</span>
          <span>${escapeHtml(tpl.trade)}</span>
        </nav>
        <p class="eyebrow">Reusable template (sample numbers)</p>
        <h1 id="qt-heading" class="hiw-statement ind-ex-heading">${escapeHtml(tpl.name)}</h1>
        <p class="lead hiw-lead">${escapeHtml(tpl.summary)}</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="qt-table-heading">
      <div class="container">
        <div class="prose-wide">
          <h2 id="qt-table-heading" class="display-h2">Standard line-item layout</h2>
          <table class="example-quote-table qt-table">
            <thead>
              <tr><th scope="col">Line item</th><th scope="col">Qty</th><th scope="col">Unit</th><th scope="col" class="num-col">Example</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr><th scope="row" colspan="3">Example total</th><td class="mono num-col">${escapeHtml(tpl.total)}</td></tr>
            </tfoot>
          </table>
          <dl class="faq-dl qt-notes">
            <div class="faq-item"><dt class="faq-q">Scope notes</dt><dd class="faq-a">${escapeHtml(tpl.scopeNotes)}</dd></div>
            <div class="faq-item"><dt class="faq-q">Exclusions</dt><dd class="faq-a">${escapeHtml(tpl.exclusions)}</dd></div>
            <div class="faq-item"><dt class="faq-q">Valid-until terms</dt><dd class="faq-a">${escapeHtml(tpl.validUntil)}</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="qt-cta-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="qt-cta-heading" class="display-h2 close-title">Use this layout in KovaQuote.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="link-underlined" href="/quote-templates">All quote templates</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: tpl.metaTitle,
    description: tpl.metaDesc,
    canonicalPath: `/quote-templates/${tpl.slug}`,
    currentPath: "/quote-templates",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Quote templates", path: "/quote-templates" },
        { name: tpl.trade, path: `/quote-templates/${tpl.slug}` },
      ], base),
    ],
  });
}

export function renderContactPage({ error = "", values = {} } = {}) {
  const base = canonicalBaseUrl();
  const errHtml = error ? `<div class="form-error" role="alert">${escapeHtml(error)}</div>` : "";

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="contact-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>Contact</span>
        </nav>
        <h1 id="contact-heading" class="hiw-statement">Questions about KovaQuote.</h1>
        <p class="lead hiw-lead">Send us a note about setup, pricing, or switching. Or start using the Free plan right now with no card.</p>
      </div>
    </section>

    <section class="band band-raised" aria-label="Contact form">
      <div class="container">
        <div class="contact-grid">
          <form class="contact-form" method="POST" action="/api/contact" novalidate>
            ${errHtml}
            <div class="field-row">
              <label class="field-label" for="demo-name">Your name</label>
              <input class="field-input" id="demo-name" name="name" type="text" required maxlength="120" autocomplete="name" value="${escapeHtml(values.name || "")}">
            </div>
            <div class="field-row">
              <label class="field-label" for="demo-email">Email</label>
              <input class="field-input" id="demo-email" name="email" type="email" required maxlength="200" autocomplete="email" value="${escapeHtml(values.email || "")}">
            </div>
            <div class="field-two">
              <div class="field-row">
                <label class="field-label" for="demo-trade">Trade</label>
                <input class="field-input" id="demo-trade" name="trade" type="text" maxlength="80" placeholder="Plumbing, HVAC, cleaning..." value="${escapeHtml(values.trade || "")}">
              </div>
              <div class="field-row">
                <label class="field-label" for="demo-crew">Crew size</label>
                <select class="field-input" id="demo-crew" name="crew_size">
                  <option value="1 (solo)"${values.crew_size === "1 (solo)" ? " selected" : ""}>1 (solo)</option>
                  <option value="2-5"${values.crew_size === "2-5" ? " selected" : ""}>2&ndash;5 staff</option>
                  <option value="6-10"${values.crew_size === "6-10" ? " selected" : ""}>6&ndash;10 staff</option>
                  <option value="11+"${values.crew_size === "11+" ? " selected" : ""}>11+ staff</option>
                </select>
              </div>
            </div>
            <div class="field-row">
              <label class="field-label" for="demo-msg">What slows down your quoting right now?</label>
              <textarea class="field-input field-textarea" id="demo-msg" name="message" rows="4" maxlength="2000">${escapeHtml(values.message || "")}</textarea>
            </div>
            <div class="hp-field" aria-hidden="true">
              <label for="company_website">Company website</label>
              <input id="company_website" name="company_website" type="text" tabindex="-1" autocomplete="off">
            </div>
            <div class="form-actions">
              <button class="btn btn-primary" type="submit">Send a message</button>
              <a class="link-underlined" href="/signup">Or start free right now</a>
            </div>
          </form>

          <aside class="focus-block contact-aside">
            <p class="eyebrow">Direct email</p>
            <h2 class="display-h2 contact-aside-title">Prefer email?</h2>
            <p class="contact-aside-body">Write directly to <a class="link-underlined" href="mailto:kovaquoteapp@gmail.com">kovaquoteapp@gmail.com</a>. We reply with straight answers about setup, pricing, or switching.</p>
            <p class="contact-aside-body mono">Self-serve Free plan: 5 estimates/month, no card required.</p>
          </aside>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Contact — KovaQuote",
    description: "Send a question to KovaQuote support or email kovaquoteapp@gmail.com. Or start free for 5 quotes a month with no credit card.",
    canonicalPath: "/contact",
    currentPath: "/contact",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Contact", path: "/contact" },
      ], base),
    ],
  });
}

export function renderSecurityPage() {
  const base = canonicalBaseUrl();
  const controls = [
    ["HTTPS and TLS everywhere", "All traffic between your phone, your customer link, and our servers runs over encrypted HTTPS."],
    ["Per-user salted scrypt passwords", "Passwords are hashed with Node scrypt and unique per-user salts. Plaintext passwords are never stored or logged."],
    ["Hardened session cookies", "Authenticated sessions use HttpOnly, SameSite=Lax, and Secure cookies with server-side token validation."],
    ["CSRF origin verification", "Every state-changing POST request verifies same-origin Origin and Referer headers before touching your workspace."],
    ["Rate limiting and login lockout", "Sliding-window rate limits and brute-force login lockouts protect signup, login, reset, and contact endpoints."],
    ["Parameterized PostgreSQL queries", "Every database read and write uses parameterized queries to block SQL injection."],
    ["Recovery-code password reset", "Because KovaQuote does not send email, password resets use a one-time recovery code shown at signup or regenerated in Settings."],
    ["Zero customer card storage", "Customers pay you directly via Venmo, Zelle, Cash App, PayPal, check, or bank transfer. KovaQuote never collects or stores customer credit cards."],
  ];
  const rowsHtml = controls.map(([q, a]) => `<div class="faq-item"><dt class="faq-q">${escapeHtml(q)}</dt><dd class="faq-a">${escapeHtml(a)}</dd></div>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="sec-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>Security</span>
        </nav>
        <h1 id="sec-heading" class="hiw-statement">Plain technical facts about how your data is protected.</h1>
        <p class="lead hiw-lead">No vague badges. Here are the exact controls shipped in KovaQuote today.</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="sec-controls-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Shipped controls</p>
          <h2 id="sec-controls-heading" class="display-h2">Eight safeguards running on every request.</h2>
        </div>
        <dl class="faq-dl">${rowsHtml}</dl>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="sec-report-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">Data portability and reporting</p>
          <h2 id="sec-report-heading" class="display-h2 cancel-title">Export your records anytime or report an issue directly.</h2>
          <p class="cancel-body">Download every estimate and invoice to CSV from your workspace at any time. To report a security issue, email <a class="link-underlined" href="mailto:kovaquoteapp@gmail.com">kovaquoteapp@gmail.com</a>. Live database and app health are published at <a class="link-underlined" href="/status">/status</a>.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Security and data protection — KovaQuote",
    description: "Review all 8 shipped KovaQuote security controls: TLS, scrypt password hashing, HttpOnly cookies, CSRF checks, rate limits, and zero card storage.",
    canonicalPath: "/security",
    currentPath: "/security",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Security", path: "/security" },
      ], base),
    ],
  });
}
