import { APP_NAME, canonicalBaseUrl } from "../lib/config.js";
import { escapeHtml } from "../lib/security.js";

const PRODUCT_ITEMS = [
  { href: "/features/quotes", title: "Quotes", desc: "Build line-item quotes on your phone in four minutes." },
  { href: "/features/invoicing", title: "Invoicing", desc: "Turn any signed estimate into an invoice in one tap." },
  { href: "/features/payments", title: "Direct payments", desc: "Get paid via any payment link or method with a 0% invoice cut." },
  { href: "/features/follow-up", title: "Follow-up", desc: "Track oldest unpaid invoices and text reminders from your number." },
  { href: "/how-it-works", title: "How it works", desc: "From driveway walkthrough to paid invoice, step by step." },
];

const INDUSTRY_ITEMS = [
  { href: "/industries/plumbing", title: "Plumbing", desc: "Clear parts-and-labor quotes before you turn a wrench." },
  { href: "/industries/electrical", title: "Electrical", desc: "Panel upgrades and service calls signed on site." },
  { href: "/industries/hvac", title: "HVAC", desc: "Repair and install quotes sent from the truck." },
  { href: "/industries/landscaping", title: "Landscaping", desc: "Seasonal cleanups and hardscape bids by the yard or visit." },
  { href: "/industries/cleaning", title: "Cleaning", desc: "Room-by-room residential and move-out quotes." },
  { href: "/industries/roofing", title: "Roofing", desc: "Tear-offs, leak repairs, and flashing bids from the ladder." },
  { href: "/industries", title: "All 18 trades", desc: "Painting, handyman, concrete, tree, fencing, and more." },
];

function orgJsonLd(base) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Organization",
    name: APP_NAME,
    url: base,
    logo: `${base}/logo-mark.svg`,
    email: "kovaquoteapp@gmail.com",
  });
}

function renderDropdown(id, label, items) {
  const links = items
    .map(
      (item) =>
        `<a class="dropdown-link" href="${escapeHtml(item.href)}"><span class="dropdown-title">${escapeHtml(item.title)}</span><span class="dropdown-desc">${escapeHtml(item.desc)}</span></a>`,
    )
    .join("");
  return `<li class="nav-item">
    <button class="nav-trigger" type="button" aria-expanded="false" aria-controls="${id}" data-dropdown-trigger>
      <span>${escapeHtml(label)}</span>
      <svg class="nav-caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>
    </button>
    <div class="nav-dropdown" id="${id}" hidden>${links}</div>
  </li>`;
}

export function marketingShell({
  title,
  description,
  canonicalPath = "/",
  currentPath = "/",
  bodyHtml = "",
  jsonLd = "",
  preloadHeroImage = false,
  robots = "",
}) {
  const base = canonicalBaseUrl();
  const canonicalUrl = `${base}${canonicalPath === "/" ? "/" : canonicalPath}`;
  const fullTitle = title.includes(APP_NAME) ? title : `${title} — ${APP_NAME}`;
  const metaDesc = description || "Build a quote on your phone, text one link, and get it signed with no customer account. Keep 100% of every invoice.";
  const structuredBlocks = Array.isArray(jsonLd)
    ? jsonLd.map((obj) => `<script type="application/ld+json">${typeof obj === "string" ? obj : JSON.stringify(obj)}</script>`).join("\n  ")
    : `<script type="application/ld+json">${jsonLd || orgJsonLd(base)}</script>`;

  const mobileProductLinks = PRODUCT_ITEMS.map(
    (item) => `<li><a class="mobile-drawer-link" href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a></li>`,
  ).join("");
  const mobileIndustryLinks = INDUSTRY_ITEMS.map(
    (item) => `<li><a class="mobile-drawer-link" href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a></li>`,
  ).join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(metaDesc)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:site_name" content="${escapeHtml(APP_NAME)}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(metaDesc)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  ${robots ? `<meta name="robots" content="${escapeHtml(robots)}">` : ""}
  <meta property="og:image" content="${escapeHtml(base)}/og/kovaquote-og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${escapeHtml(base)}/og/kovaquote-og.png">
  <meta name="twitter:title" content="${escapeHtml(fullTitle)}">
  <meta name="twitter:description" content="${escapeHtml(metaDesc)}">
  <meta name="theme-color" content="#F4F1EA">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="KovaQuote">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="preload" href="/fonts/instrument-serif-400.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/public-sans-400.woff2" as="font" type="font/woff2" crossorigin>
  ${preloadHeroImage ? '<link rel="preload" href="/screens/estimate.avif" as="image" type="image/avif">' : ""}
  <link rel="stylesheet" href="/marketing.css">
  ${structuredBlocks}
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>

  <header class="site-header">
    <div class="container header-inner">
      <a class="brand-link" href="/" aria-label="${escapeHtml(APP_NAME)} home">
        <img class="brand-mark" src="/logo-mark.svg" alt="" width="32" height="32">
        <span class="brand-name">${escapeHtml(APP_NAME)}</span>
      </a>

      <nav class="nav-desktop" aria-label="Primary">
        <ul class="nav-list">
          ${renderDropdown("nav-product", "Product", PRODUCT_ITEMS)}
          ${renderDropdown("nav-industries", "Industries", INDUSTRY_ITEMS)}
          <li class="nav-item"><a class="nav-link" href="/pricing"${currentPath === "/pricing" ? ' aria-current="page"' : ""}>Pricing</a></li>
          <li class="nav-item"><a class="nav-link" href="/customers"${currentPath === "/customers" ? ' aria-current="page"' : ""}>Customers</a></li>
          <li class="nav-item"><a class="btn btn-primary btn-sm" href="/signup">Start free &mdash; no card</a></li>
        </ul>
      </nav>

      <button class="nav-mobile-toggle" type="button" aria-expanded="false" aria-controls="mobile-nav-drawer" data-mobile-toggle>Menu</button>
    </div>

    <div class="mobile-drawer" id="mobile-nav-drawer" hidden>
      <div class="container">
        <div class="mobile-drawer-group">
          <span class="mobile-drawer-label">Product</span>
          <ul class="mobile-drawer-list">${mobileProductLinks}</ul>
        </div>
        <div class="mobile-drawer-group">
          <span class="mobile-drawer-label">Industries</span>
          <ul class="mobile-drawer-list">${mobileIndustryLinks}</ul>
        </div>
        <div class="mobile-drawer-group">
          <ul class="mobile-drawer-list">
            <li><a class="mobile-drawer-link" href="/pricing">Pricing</a></li>
            <li><a class="mobile-drawer-link" href="/customers">Customers</a></li>
            <li><a class="mobile-drawer-link" href="/login">Sign in</a></li>
          </ul>
          <div class="mobile-drawer-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="btn btn-secondary" href="/pricing">See pricing</a>
          </div>
        </div>
      </div>
    </div>
  </header>

  <main id="main">
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-top">
        <a class="footer-brand" href="/">
          <img class="brand-mark" src="/logo-mark.svg" alt="" width="32" height="32">
          <span class="footer-brand-name">${escapeHtml(APP_NAME)}</span>
        </a>
        <p class="footer-tagline">Built for solo and small businesses. Simple phone quoting and zero-fee invoicing.</p>
      </div>

      <div class="footer-grid">
        <div>
          <h2 class="footer-col-title">Product</h2>
          <ul class="footer-links">
            <li><a class="footer-link" href="/features/quotes">Quotes</a></li>
            <li><a class="footer-link" href="/features/invoicing">Invoicing</a></li>
            <li><a class="footer-link" href="/features/payments">Direct payments</a></li>
            <li><a class="footer-link" href="/features/follow-up">Follow-up</a></li>
            <li><a class="footer-link" href="/how-it-works">How it works</a></li>
            <li><a class="footer-link" href="/pricing">Pricing</a></li>
          </ul>
        </div>

        <div>
          <h2 class="footer-col-title">Trades &amp; compare</h2>
          <ul class="footer-links">
            <li><a class="footer-link" href="/industries/plumbing">Plumbing</a></li>
            <li><a class="footer-link" href="/industries/electrical">Electrical</a></li>
            <li><a class="footer-link" href="/industries/hvac">HVAC</a></li>
            <li><a class="footer-link" href="/industries/landscaping">Landscaping</a></li>
            <li><a class="footer-link" href="/industries/cleaning">Cleaning</a></li>
            <li><a class="footer-link" href="/guides">Guides</a></li>
            <li><a class="footer-link" href="/calculators">Calculators</a></li>
            <li><a class="footer-link" href="/templates">Templates</a></li>
            <li><a class="footer-link" href="/compare/jobber">Compare Jobber</a></li>
            <li><a class="footer-link" href="/compare/joist">Compare Joist</a></li>
            <li><a class="footer-link" href="/switch">All comparisons</a></li>
          </ul>
        </div>

        <div>
          <h2 class="footer-col-title">Company</h2>
          <ul class="footer-links">
            <li><a class="footer-link" href="/customers">Customers</a></li>
            <li><a class="footer-link" href="/about">About</a></li>
            <li><a class="footer-link" href="/contact">Contact</a></li>
            <li><a class="footer-link" href="/security">Security</a></li>
            <li><a class="footer-link" href="/status">System status</a></li>
          </ul>
        </div>

        <div>
          <h2 class="footer-col-title">Account</h2>
          <ul class="footer-links">
            <li><a class="footer-link" href="/signup">Start a free quote</a></li>
            <li><a class="footer-link" href="/login">Sign in</a></li>
            <li><a class="footer-link" href="/pricing">Plans &amp; billing</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <span>&copy; 2026 ${escapeHtml(APP_NAME)}. Built for service crews.</span>
        <div class="footer-legal">
          <a href="/legal/terms">Terms</a>
          <a href="/legal/privacy">Privacy</a>
          <a href="/legal/cookies">Cookies</a>
        </div>
      </div>
    </div>
  </footer>

  <script src="/marketing.js" defer></script>
  <script src="/analytics.js" defer></script>
</body>
</html>`;
}

export function renderHomeHeroPage() {
  const bodyHtml = `
    <section class="hero-band band-paper" aria-labelledby="hero-heading">
      <div class="container">
        <div class="hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">For 1&ndash;10 person service businesses</p>
            <h1 id="hero-heading" class="display-h1 hero-title">Send a quote in 4&nbsp;minutes.</h1>
            <p class="lead hero-sub">Price the job on your phone and get it signed.</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/signup">Start a free quote</a>
              <a class="link-underlined" href="/how-it-works">See how it works</a>
            </div>
            <p class="hero-friction">Free for 5 quotes a month. No card.</p>
          </div>

          <div class="hero-media">
            <figure class="hero-shot-frame">
              <picture>
                <source srcset="/screens/estimate.avif" type="image/avif">
                <source srcset="/screens/estimate.webp" type="image/webp">
                <img
                  src="/screens/estimate.png"
                  alt="KovaQuote estimate builder on a phone showing line items, total, and send button"
                  width="780"
                  height="1688"
                  fetchpriority="high"
                  decoding="async"
                >
              </picture>
            </figure>
          </div>
        </div>
      </div>
    </section>

    <section class="proof-strip" aria-label="The essentials">
      <div class="container proof-strip-inner">
        <span class="proof-strip-label">The essentials</span>
        <ul class="proof-strip-facts mono">
          <li>$0 free plan, 5 quotes a month, no card</li>
          <li>$19/mo unlimited</li>
          <li>18 trades</li>
          <li>1-tap quote to invoice</li>
        </ul>
      </div>
    </section>
  `;

  return marketingShell({
    title: "KovaQuote — Send a quote in 4 minutes from your phone",
    description: "Build a quote on site from your phone, text one link, and get it signed with no customer account. Free for 5 quotes a month.",
    canonicalPath: "/",
    currentPath: "/",
    bodyHtml,
    preloadHeroImage: true,
  });
}
