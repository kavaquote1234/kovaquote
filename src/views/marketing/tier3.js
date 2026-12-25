import { marketingShell } from "../marketingShell.js";
import { orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { APP_NAME, canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";

const LEGAL_DOCS = {
  terms: {
    slug: "terms",
    title: "Terms of Service",
    metaTitle: "Terms of Service — KovaQuote",
    metaDesc: "KovaQuote Terms of Service covering account rules, Free and Unlimited plans, direct customer payments, and data ownership.",
    updated: "December 24, 2026",
    sections: [
      ["1. What KovaQuote provides", "KovaQuote provides web software for creating estimates, sharing customer approval links, converting signed estimates into invoices, and tracking unpaid balances."],
      ["2. Direct customer payments", "KovaQuote does not process customer invoice payments, does not collect customer credit cards, and does not hold funds. Your customer pays you directly using the methods you list, and you mark invoices paid."],
      ["3. Plans and billing", "The Free plan includes 5 estimates per month at $0 with no expiration. Paid Unlimited plans ($19/month or $149/year) cover your subscription to use KovaQuote and may be canceled anytime from billing settings."],
      ["4. Messaging responsibility", "KovaQuote does not send texts or emails on your behalf. When you tap send or remind, your own device messaging app opens so you control every message sent from your phone number."],
      ["5. Your data and export", "You own every estimate, invoice, and saved item you enter. You may export your workspace to CSV at any time or request account deletion by emailing kovaquoteapp@gmail.com."],
      ["6. Acceptable use and liability", "Do not use KovaQuote for unlawful billing or spam. Software is provided as-is to the fullest extent permitted by law. Contact kovaquoteapp@gmail.com with any questions."],
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Privacy Policy",
    metaTitle: "Privacy Policy — KovaQuote",
    metaDesc: "How KovaQuote stores account and quote data in PostgreSQL, avoids third-party ad trackers, never collects customer cards, and supports CSV export.",
    updated: "December 24, 2026",
    sections: [
      ["1. Information we store", "We store the account email, business name, saved item prices, direct payment instructions, estimates, approval snapshots, invoices, and demo requests you submit in PostgreSQL."],
      ["2. Zero customer card data", "KovaQuote does not process customer invoice payments and never collects or stores customer credit card or bank numbers."],
      ["3. No automated outreach", "KovaQuote does not send texts or emails to your customers. Your workspace data is never sold to data brokers or ad networks."],
      ["4. Cookies and sessions", "We use strictly necessary HttpOnly session cookies to keep you signed in to your workspace. We do not run third-party advertising pixels."],
      ["5. Export and deletion", "You can export all estimates and invoices to CSV from your workspace at any time. To delete your account and stored records, email kovaquoteapp@gmail.com."],
    ],
  },
  dpa: {
    slug: "dpa",
    title: "Data Processing Addendum",
    metaTitle: "Data Processing Addendum — KovaQuote",
    metaDesc: "KovaQuote Data Processing Addendum covering business customer data processing, PostgreSQL storage, security controls, and deletion on request.",
    updated: "December 24, 2026",
    sections: [
      ["1. Roles", "You act as the controller of your customer contact names, job addresses, estimates, and invoices. KovaQuote processes that data solely to deliver the quoting and invoicing workspace."],
      ["2. Security measures", "KovaQuote enforces HTTPS/TLS in transit, per-user salted scrypt password hashing, HttpOnly SameSite=Lax session cookies, CSRF origin verification, rate limiting, and parameterized PostgreSQL queries."],
      ["3. Sub-processors", "Infrastructure hosting, managed PostgreSQL storage, and Stripe subscription billing (for your KovaQuote plan only) support delivery of the service."],
      ["4. Deletion and export", "Export your full dataset to CSV anytime. Upon verified deletion request to kovaquoteapp@gmail.com, account records are removed from active production tables."],
    ],
  },
  cookies: {
    slug: "cookies",
    title: "Cookie Policy",
    metaTitle: "Cookie Policy — KovaQuote",
    metaDesc: "KovaQuote uses only strictly necessary session cookies for workspace login and zero third-party ad or tracking cookies.",
    updated: "December 24, 2026",
    sections: [
      ["1. Strictly necessary cookies only", "KovaQuote sets one HttpOnly, SameSite=Lax session cookie when you sign in to your workspace so your browser stays authenticated between pages."],
      ["2. No advertising or tracking cookies", "Marketing pages set zero tracking cookies, zero cross-site ad pixels, and zero retargeting scripts."],
      ["3. Managing cookies", "Signing out clears your session cookie immediately. You can also clear cookies in your browser settings at any time."],
    ],
  },
};

export function renderLegalPage(slug) {
  const doc = LEGAL_DOCS[slug];
  if (!doc) return null;
  const base = canonicalBaseUrl();
  const secHtml = doc.sections.map(([h, p]) => `<section class="legal-sec">
    <h2 class="legal-h2">${escapeHtml(h)}</h2>
    <p class="legal-p">${escapeHtml(p)}</p>
  </section>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="legal-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <span>Legal</span><span aria-hidden="true">/</span>
          <span>${escapeHtml(doc.title)}</span>
        </nav>
        <p class="eyebrow">Updated ${escapeHtml(doc.updated)}</p>
        <h1 id="legal-heading" class="hiw-statement ind-ex-heading">${escapeHtml(doc.title)}</h1>
      </div>
    </section>

    <section class="band band-raised" aria-label="Legal document">
      <div class="container">
        <div class="legal-prose">
          ${secHtml}
          <p class="legal-p mono">Questions: <a class="link-underlined" href="mailto:kovaquoteapp@gmail.com">kovaquoteapp@gmail.com</a></p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: doc.metaTitle,
    description: doc.metaDesc,
    canonicalPath: `/legal/${doc.slug}`,
    currentPath: `/legal/${doc.slug}`,
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: doc.title, path: `/legal/${doc.slug}` },
      ], base),
    ],
  });
}

export function renderThanksPage(kind) {
  const isDemo = kind === "demo" || kind === "contact";
  const title = isDemo ? "Message received" : "Account ready";
  const h1 = isDemo ? "Message received." : "Your KovaQuote workspace is ready.";
  const lead = isDemo
    ? "We will reply to your email soon. You can also start using the Free plan right now with no card."
    : "Open your workspace to save your first item prices and send your first quote in four minutes.";
  const primaryHref = isDemo ? "/signup" : "/";
  const primaryLabel = isDemo ? "Start free — no card" : "Open workspace";

  const bodyHtml = `
    <section class="band band-paper" aria-labelledby="thanks-heading">
      <div class="container">
        <div class="close-inner">
          <p class="eyebrow">Confirmed</p>
          <h1 id="thanks-heading" class="display-h1">${escapeHtml(h1)}</h1>
          <p class="lead">${escapeHtml(lead)}</p>
          <div class="close-actions">
            <a class="btn btn-primary" href="${primaryHref}">${primaryLabel}</a>
            <a class="link-underlined" href="/how-it-works">See how it works</a>
          </div>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: `${title} — ${APP_NAME}`,
    description: lead,
    canonicalPath: kind === "contact" ? "/thanks/contact" : isDemo ? "/thanks/demo" : "/thanks/signup",
    currentPath: kind === "contact" ? "/thanks/contact" : isDemo ? "/thanks/demo" : "/thanks/signup",
    bodyHtml,
    robots: "noindex, nofollow",
  });
}

export function renderErrorPage(status = 404) {
  const is500 = status >= 500;
  const code = is500 ? "500" : "404";
  const h1 = is500 ? "Something broke on our end." : "That page is not here.";
  const lead = is500
    ? "Your saved quotes and invoices are safe in PostgreSQL. Try refreshing in a moment or check system status."
    : "Check the address or jump back to the home page, pricing, or how it works.";

  const bodyHtml = `
    <section class="band band-paper" aria-labelledby="err-heading">
      <div class="container">
        <div class="close-inner">
          <p class="eyebrow">Error ${code}</p>
          <h1 id="err-heading" class="display-h1">${escapeHtml(h1)}</h1>
          <p class="lead">${escapeHtml(lead)}</p>
          <div class="close-actions">
            <a class="btn btn-primary" href="/">Back to home</a>
            <a class="link-underlined" href="/pricing">See pricing</a>
            <a class="link-underlined" href="/status">System status</a>
          </div>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: is500 ? `500 Server error — ${APP_NAME}` : `404 Not found — ${APP_NAME}`,
    description: lead,
    canonicalPath: `/${code}`,
    currentPath: `/${code}`,
    bodyHtml,
    robots: "noindex, nofollow",
  });
}

export function renderStatusPage({ dbOk = true, checkedAt = new Date().toISOString() } = {}) {
  const base = canonicalBaseUrl();
  const overall = dbOk ? "All systems operational" : "Database degraded";
  const dbLabel = dbOk ? "Operational (SELECT 1 passed)" : "Degraded (connection check failed)";

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="status-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>System status</span>
        </nav>
        <p class="eyebrow">Live health check</p>
        <h1 id="status-heading" class="hiw-statement ind-ex-heading">${escapeHtml(overall)}.</h1>
        <p class="lead hiw-lead">Checked live against the web server and PostgreSQL database on every page load.</p>
      </div>
    </section>

    <section class="band band-raised" aria-label="Component checks">
      <div class="container">
        <ul class="trade-list">
          <li class="trade-row trade-static-row">
            <span class="trade-num mono">01</span>
            <span class="trade-name">Web application</span>
            <span class="trade-detail mono">Operational</span>
          </li>
          <li class="trade-row trade-static-row">
            <span class="trade-num mono">02</span>
            <span class="trade-name">PostgreSQL database</span>
            <span class="trade-detail mono">${escapeHtml(dbLabel)}</span>
          </li>
          <li class="trade-row trade-static-row">
            <span class="trade-num mono">03</span>
            <span class="trade-name">Checked at (UTC)</span>
            <span class="trade-detail mono">${escapeHtml(checkedAt)}</span>
          </li>
        </ul>
      </div>
    </section>
  `;

  return marketingShell({
    title: "System status — KovaQuote",
    description: "Live operational status for the KovaQuote web application and PostgreSQL database, checked on every request.",
    canonicalPath: "/status",
    currentPath: "/status",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "System status", path: "/status" },
      ], base),
    ],
  });
}
