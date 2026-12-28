import { marketingShell } from "../marketingShell.js";
import { orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { renderRelatedSeoBand } from "./seoContent.js";
import { canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";
import { QUOTE_TEMPLATES, findQuoteTemplate } from "./quoteTemplates.js";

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

function templatePlainText(tpl) {
  const pad = (s, n) => String(s).padEnd(n, " ");
  const w1 = Math.max(9, ...tpl.rows.map((r) => r[0].length)) + 2;
  const lines = [
    `${tpl.trade.toUpperCase()} QUOTE`,
    "",
    "From: [Your business name] | [Phone] | [Email]",
    "To: [Customer name] | [Job address] | [Phone or email]",
    "Quote #: [Number]    Date: [Date]    Valid until: [Date]",
    "",
    pad("Line item", w1) + pad("Qty", 7) + pad("Unit", 11) + "Amount",
    "-".repeat(w1 + 7 + 11 + 10),
    ...tpl.rows.map(([item, qty, unit, amt]) => pad(item, w1) + pad(qty, 7) + pad(unit, 11) + amt),
    "-".repeat(w1 + 7 + 11 + 10),
    pad("Total", w1 + 7 + 11) + tpl.total,
    "",
    "SCOPE NOTES",
    tpl.scopeNotes,
    "",
    "NOT INCLUDED",
    tpl.exclusions,
    "",
    "TERMS",
    tpl.validUntil,
    ...tpl.terms.map((t) => `- ${t}`),
    "",
    "Customer approval: [Name]    Date: [Date]",
  ];
  return lines.join("\\n");
}

function faqJsonLd(faqs) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map(([q, a]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
}

function templateListJsonLd(base) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Free trade quote templates",
    itemListElement: QUOTE_TEMPLATES.map((t, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: t.name,
      url: `${base}/quote-templates/${t.slug}`,
    })),
  };
}

export function renderQuoteTemplatesHubPage() {
  const base = canonicalBaseUrl();
  const rows = QUOTE_TEMPLATES.map((t, idx) => `<li class="trade-row">
    <a class="trade-link" href="/quote-templates/${t.slug}">
      <span class="trade-num mono">${String(idx + 1).padStart(2, "0")}</span>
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
        <p class="lead hiw-lead">Copy the line-item structure, scope notes, exclusions, and valid-until terms straight into your KovaQuote account. Every template is free to use, with a printable layout and a plain-text version you can copy.</p>
      </div>
    </section>

    <section class="band band-raised" aria-label="Template directory">
      <div class="container">
        <ul class="trade-list">${rows}</ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="qt-anatomy-heading">
      <div class="container">
        <div class="prose-wide">
          <p class="eyebrow">What every quote needs</p>
          <h2 id="qt-anatomy-heading" class="display-h2">The parts of a quote customers approve faster.</h2>
          <dl class="faq-dl qt-notes">
            <div class="faq-item"><dt class="faq-q">Your details and the customer's</dt><dd class="faq-a">Business name, phone, and email, plus the customer name, job address, quote number, and date.</dd></div>
            <div class="faq-item"><dt class="faq-q">Line items with quantity and unit</dt><dd class="faq-a">One line per part of the job, with the quantity and the unit it is priced by: hour, square foot, cubic yard, square, or item.</dd></div>
            <div class="faq-item"><dt class="faq-q">Scope notes</dt><dd class="faq-a">What the price includes, written plainly enough that the customer and your crew read it the same way.</dd></div>
            <div class="faq-item"><dt class="faq-q">Not included</dt><dd class="faq-a">The work a customer might assume is covered, such as patching, permits, haul-away, or stump grinding.</dd></div>
            <div class="faq-item"><dt class="faq-q">Totals, tax, and valid-until date</dt><dd class="faq-a">Subtotal, tax if you charge it, the total, and how long the price holds.</dd></div>
            <div class="faq-item"><dt class="faq-q">Terms and approval</dt><dd class="faq-a">Deposit, payment methods, change-order handling, and a place for the customer to approve.</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="qt-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="qt-close-heading" class="display-h2 close-title">Save your own line items once and reuse them on every job.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="link-underlined" href="/templates">More estimate &amp; invoice templates</a>
            <a class="link-underlined" href="/guides">Pricing &amp; estimating guides</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Free trade quote templates — plumbing, HVAC, roofing, painting, and more",
    description: "10 free, reusable trade quote templates with line items, quantities, scope notes, exclusions, and terms. Copy, print, or send any layout free in KovaQuote.",
    canonicalPath: "/quote-templates",
    currentPath: "/quote-templates",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Quote templates", path: "/quote-templates" },
      ], base),
      templateListJsonLd(base),
    ],
  });
}

export function renderQuoteTemplatePage(slug) {
  const tpl = findQuoteTemplate(slug);
  if (!tpl) return null;
  const base = canonicalBaseUrl();
  const rowsHtml = tpl.rows.map(([item, qty, unit, amt]) => `<tr>
    <td>${escapeHtml(item)}</td>
    <td class="mono">${escapeHtml(qty)}</td>
    <td class="mono">${escapeHtml(unit)}</td>
    <td class="mono num-col">${escapeHtml(amt)}</td>
  </tr>`).join("");

  const lineItemsHtml = tpl.lineItems.map(([item, unit, note]) => `<tr>
    <td>${escapeHtml(item)}</td>
    <td class="mono">${escapeHtml(unit)}</td>
    <td>${escapeHtml(note)}</td>
  </tr>`).join("");

  const tipsHtml = tpl.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join("");
  const termsHtml = tpl.terms.map((t) => `<li>${escapeHtml(t)}</li>`).join("");
  const faqHtml = tpl.faqs.map(([q, a]) => `<div class="faq-item"><dt class="faq-q">${escapeHtml(q)}</dt><dd class="faq-a">${escapeHtml(a)}</dd></div>`).join("");

  const related = QUOTE_TEMPLATES.filter((t) => t.slug !== slug);
  const relatedHtml = related.map((t, idx) => `<li class="trade-row">
    <a class="trade-link" href="/quote-templates/${t.slug}">
      <span class="trade-num mono">${String(idx + 1).padStart(2, "0")}</span>
      <span class="trade-name">${t.trade}</span>
      <span class="trade-detail">${t.summary}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");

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
        <div class="hero-actions qt-actions qt-no-print">
          <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
          <button class="btn btn-secondary" type="button" data-print-template>Print this template</button>
          <a class="link-underlined" href="/free-quote-generator/${escapeHtml(tpl.slug)}">Make your own version of this quote</a>
        </div>
        <p class="hero-friction">Free for 5 quotes a month. No card.</p>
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

    <section class="band band-paper" aria-labelledby="qt-intro-heading">
      <div class="container">
        <div class="prose-wide">
          <p class="eyebrow">How to use it</p>
          <h2 id="qt-intro-heading" class="display-h2">Writing a ${escapeHtml(tpl.trade.toLowerCase())} quote that is easy to approve.</h2>
          <p class="feat-body">${escapeHtml(tpl.intro)}</p>
          <h3 class="qt-subhead">Common ${escapeHtml(tpl.trade.toLowerCase())} line items</h3>
          <table class="example-quote-table qt-lines">
            <thead>
              <tr><th scope="col">Line item</th><th scope="col">Usually priced</th><th scope="col">What to note</th></tr>
            </thead>
            <tbody>${lineItemsHtml}</tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="qt-tips-heading">
      <div class="container">
        <div class="qt-two-col">
          <div>
            <p class="eyebrow">Before you send</p>
            <h2 id="qt-tips-heading" class="display-h2 qt-subhead-lg">Details worth checking</h2>
            <ul class="qt-bullets">${tipsHtml}</ul>
          </div>
          <div>
            <p class="eyebrow">Terms</p>
            <h2 class="display-h2 qt-subhead-lg">Payment and change terms</h2>
            <ul class="qt-bullets">${termsHtml}</ul>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="qt-copy-heading">
      <div class="container">
        <div class="prose-wide">
          <p class="eyebrow">Copy or print</p>
          <h2 id="qt-copy-heading" class="display-h2">Plain-text ${escapeHtml(tpl.trade.toLowerCase())} quote template</h2>
          <p class="feat-body">Copy this into a document, email, or text, then replace the bracketed fields and sample numbers with your own.</p>
          <div class="qt-copy-actions qt-no-print">
            <button class="btn btn-secondary" type="button" data-copy-template="qt-plain-text">Copy template</button>
            <button class="btn btn-secondary" type="button" data-print-template>Print</button>
            <span class="mono t-muted qt-copy-status" data-copy-status role="status" aria-live="polite"></span>
          </div>
          <pre class="qt-plain" id="qt-plain-text">${escapeHtml(templatePlainText(tpl))}</pre>
        </div>
      </div>
    </section>

    <section class="band band-raised qt-no-print" aria-labelledby="qt-send-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">Send it as a link</p>
          <h2 id="qt-send-heading" class="display-h2 cancel-title">Turn this template into a quote your customer can approve.</h2>
          <p class="cancel-body">Build the quote on your phone with saved line items, text one private link from your own number, and your customer approves with no account. One tap turns an approved quote into an invoice with your direct payment details.</p>
          <div class="close-actions qt-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="link-underlined" href="${escapeHtml(tpl.industry)}">KovaQuote for ${escapeHtml(tpl.trade.toLowerCase())}</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>

    <section class="band band-paper qt-no-print" aria-labelledby="qt-faq-heading">
      <div class="container">
        <div class="prose-wide">
          <p class="eyebrow">Questions</p>
          <h2 id="qt-faq-heading" class="display-h2">${escapeHtml(tpl.trade)} quote questions</h2>
          <dl class="faq-dl qt-notes">${faqHtml}</dl>
        </div>
      </div>
    </section>

    ${renderRelatedSeoBand(tpl.slug, `Related ${tpl.trade.toLowerCase()} guides and templates`)}
    ${({
      "pressure-washing": ["pressure-washing", "pressure washing"],
      cleaning: ["house-cleaning", "house cleaning"],
      landscaping: ["lawn-care", "lawn care"],
      painting: ["painting", "painting"],
      handyman: ["handyman", "handyman"],
    })[tpl.slug] ? `<section class="band band-paper qt-no-print"><div class="container"><p class="calc-link-note">Want to run the numbers? Use the free <a href="/calculators/${({
      "pressure-washing": "pressure-washing",
      cleaning: "house-cleaning",
      landscaping: "lawn-care",
      painting: "painting",
      handyman: "handyman",
    })[tpl.slug]}">${({
      "pressure-washing": "pressure washing",
      cleaning: "house cleaning",
      landscaping: "lawn care",
      painting: "painting",
      handyman: "handyman",
    })[tpl.slug]} pricing calculator</a>.</p></div></section>` : ""}

    <section class="band band-raised qt-no-print" aria-labelledby="qt-more-heading">
      <div class="container">
        <div class="trades-head"><p class="eyebrow">More templates</p><h2 id="qt-more-heading" class="display-h2">Quote templates for other trades.</h2></div>
        <ul class="trade-list">${relatedHtml}</ul>
        <div class="simple-grid-link"><a class="link-underlined" href="/quote-templates">All quote templates &rarr;</a></div>
      </div>
    </section>

    <section class="band band-paper close-band qt-no-print" aria-labelledby="qt-cta-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="qt-cta-heading" class="display-h2 close-title">Use this layout in KovaQuote.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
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
      faqJsonLd(tpl.faqs),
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
    ["Zero customer card storage", "Customers pay you directly via any payment link or method you list (Venmo, Zelle, Cash App, PayPal, Square, Stripe, custom URL, check, cash, or bank transfer). KovaQuote takes 0% and never collects or stores customer credit cards."],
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
