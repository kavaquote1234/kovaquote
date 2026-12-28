import { SEO_PAGES, SEO_PAGES_BY_PATH } from "./seoPagesData.js";
import { canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";
import { marketingShell } from "../marketingShell.js";
import { breadcrumbJsonLd, orgJsonLdObject } from "./helpers.js";

function safeHref(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) return url;
  return "";
}

export function renderInlineSafe(raw) {
  let out = escapeHtml(String(raw || ""));
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, escapedUrl) => {
    const decoded = escapedUrl.replace(/&amp;/g, "&");
    const href = safeHref(decoded);
    if (!href) return label;
    const isExt = /^https?:\/\//i.test(href) && !href.startsWith("https://kovaquote.com");
    const extra = isExt ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a class="link-underlined" href="${escapeHtml(href)}"${extra}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  return out;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function renderMarkdownSafe(markdown) {
  const rawLines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  // Strip a single leading H1 (# ...) so the page H1 is never duplicated
  let start = 0;
  while (start < rawLines.length && !rawLines[start].trim()) start += 1;
  if (start < rawLines.length && /^#\s+/.test(rawLines[start].trim())) {
    start += 1;
    while (start < rawLines.length && !rawLines[start].trim()) start += 1;
  }

  const lines = rawLines.slice(start);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push('<hr class="seo-hr">');
      i += 1;
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = Math.max(2, Math.min(4, hMatch[1].length));
      blocks.push(`<h${level} class="seo-h${level}">${renderInlineSafe(hMatch[2])}</h${level}>`);
      i += 1;
      continue;
    }

    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headerCells = splitTableRow(trimmed);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim() && lines[i].trim().includes("|")) {
        bodyRows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const thead = "<thead><tr>" + headerCells.map((c) => `<th scope="col">${renderInlineSafe(c)}</th>`).join("") + "</tr></thead>";
      const tbody =
        "<tbody>" +
        bodyRows
          .map(
            (row) =>
              "<tr>" +
              row
                .map((cell, idx) =>
                  idx === 0
                    ? `<th scope="row">${renderInlineSafe(cell)}</th>`
                    : `<td>${renderInlineSafe(cell)}</td>`,
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody>";
      blocks.push(`<div class="seo-table-wrap"><table class="seo-table">${thead}${tbody}</table></div>`);
      continue;
    }

    if (trimmed.startsWith("> ")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(`<blockquote class="seo-quote"><p>${renderInlineSafe(quoteLines.join(" "))}</p></blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineSafe(lines[i].trim().replace(/^[-*]\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ul class="seo-list">${items.join("")}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInlineSafe(lines[i].trim().replace(/^\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      blocks.push(`<ol class="seo-list seo-list-ol">${items.join("")}</ol>`);
      continue;
    }

    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith("> ") &&
      !(lines[i].trim().includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(`<p>${renderInlineSafe(paraLines.join(" "))}</p>`);
  }

  return blocks.join("\n");
}

const SECTION_META = {
  guides: { label: "Guides", href: "/guides", eyebrow: "Guide" },
  templates: { label: "Templates", href: "/templates", eyebrow: "Template" },
  compare: { label: "Compare", href: "/switch", eyebrow: "Compare" },
};

function seoCloseBand(heading, generatorLink = "/free-quote-generator") {
  return `
    <section class="band band-raised close-band" aria-labelledby="seo-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="seo-close-heading" class="display-h2 close-title">${escapeHtml(heading)}</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="link-underlined" href="${escapeHtml(generatorLink)}">Try the free quote generator</a>
          </div>
          <p class="hero-friction">Free for 5 estimates a month. Paid plans are $19/month or $149/year.</p>
        </div>
      </div>
    </section>
  `;
}


const CALCULATOR_FROM_SEO = {
  "/guides/how-to-price-pressure-washing-jobs": ["pressure-washing", "pressure washing"],
  "/guides/how-to-price-house-cleaning-jobs": ["house-cleaning", "house cleaning"],
  "/guides/how-to-price-painting-jobs": ["painting", "painting"],
  "/guides/how-to-price-handyman-jobs": ["handyman", "handyman"],
  "/guides/how-to-price-window-cleaning-jobs": ["window-cleaning", "window cleaning"],
  "/templates/pressure-washing-invoice": ["pressure-washing", "pressure washing"],
  "/templates/house-cleaning-invoice": ["house-cleaning", "house cleaning"],
  "/templates/lawn-care-invoice": ["lawn-care", "lawn care"],
  "/templates/painting-invoice": ["painting", "painting"],
  "/templates/handyman-invoice": ["handyman", "handyman"],
  "/templates/window-cleaning-estimate": ["window-cleaning", "window cleaning"],
  "/templates/window-cleaning-invoice": ["window-cleaning", "window cleaning"],
};

function calculatorCallout(pathname) {
  const match = CALCULATOR_FROM_SEO[pathname];
  if (!match) return "";
  const [slug, name] = match;
  const campaign = pathname.split("/").pop();
  return `<p class="calc-link-note">Want to run the numbers? Use the free <a href="/calculators/${slug}?utm_source=site&amp;utm_medium=calculator-link&amp;utm_campaign=${campaign}">${name} pricing calculator</a>.</p>`;
}

export function renderSeoPage(pathname) {
  const page = SEO_PAGES_BY_PATH.get(pathname);
  if (!page) return null;
  const base = canonicalBaseUrl();
  const sec = SECTION_META[page.section] || SECTION_META.guides;
  const articleHtml = renderMarkdownSafe(page.body);
  const siblings = SEO_PAGES.filter((p) => p.section === page.section && p.path !== page.path).slice(0, 6);

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="seo-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="${sec.href}">${escapeHtml(sec.label)}</a><span aria-hidden="true">/</span>
          <span>${escapeHtml(page.h1)}</span>
        </nav>
        <p class="eyebrow">${escapeHtml(sec.eyebrow)}</p>
        <h1 id="seo-heading" class="hiw-statement">${escapeHtml(page.h1)}</h1>
        <p class="hiw-sub">${escapeHtml(page.metaDescription)}</p>
        <div class="close-actions">
          <a class="btn btn-primary" href="${escapeHtml(page.generatorLink)}">Try the free quote generator</a>
          <a class="link-underlined" href="/signup">Start free &mdash; 5 estimates/mo</a>
        </div>
      </div>
    </section>

    <section class="band band-raised seo-article-band">
      <div class="container">
        <article class="seo-article prose-wide">
          ${articleHtml}
          ${calculatorCallout(page.path)}
        </article>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="seo-related-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">More ${escapeHtml(sec.label.toLowerCase())}</p>
          <h2 id="seo-related-heading" class="display-h2">Keep reading</h2>
        </div>
        <ul class="trade-list">
          ${siblings
            .map(
              (s, idx) => `<li class="trade-row"><a class="trade-link" href="${escapeHtml(s.path)}">
                <span class="trade-num mono">${String(idx + 1).padStart(2, "0")}</span>
                <span class="trade-name">${escapeHtml(s.h1)}</span>
                <span class="trade-detail">${escapeHtml(s.metaDescription)}</span>
                <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
              </a></li>`,
            )
            .join("")}
        </ul>
      </div>
    </section>

    ${seoCloseBand("Send your next estimate from your phone in minutes.", page.generatorLink)}
  `;

  return marketingShell({
    title: page.title,
    description: page.metaDescription,
    canonicalPath: page.path,
    currentPath: page.path,
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: page.h1,
        description: page.metaDescription,
        mainEntityOfPage: `${base}${page.path}`,
        publisher: { "@type": "Organization", name: "KovaQuote", url: base },
      },
      breadcrumbJsonLd(
        [
          { name: "Home", path: "/" },
          { name: sec.label, path: sec.href },
          { name: page.h1, path: page.path },
        ],
        base,
      ),
    ],
  });
}

export function renderGuidesIndexPage() {
  const base = canonicalBaseUrl();
  const guides = SEO_PAGES.filter((p) => p.section === "guides");
  const pricingGuides = guides.filter((p) => p.slug.startsWith("how-to-price-"));
  const workflowGuides = guides.filter((p) => !p.slug.startsWith("how-to-price-"));

  const renderRows = (items) =>
    items
      .map(
        (g, idx) => `<li class="trade-row"><a class="trade-link" href="${escapeHtml(g.path)}">
          <span class="trade-num mono">${String(idx + 1).padStart(2, "0")}</span>
          <span class="trade-name">${escapeHtml(g.h1)}</span>
          <span class="trade-detail">${escapeHtml(g.metaDescription)}</span>
          <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
        </a></li>`,
      )
      .join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="guides-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <span>Guides</span>
        </nav>
        <p class="eyebrow">Guides</p>
        <h1 id="guides-heading" class="hiw-statement">Estimating, pricing, and invoicing guides for service businesses.</h1>
        <p class="hiw-sub">Plain-English guides on writing clear estimates, pricing common jobs, getting written approval with no customer login, and following up on unpaid invoices.</p>
        <div class="close-actions">
          <a class="btn btn-primary" href="/free-quote-generator">Try the free quote generator</a>
          <a class="link-underlined" href="/templates">Browse templates</a>
        </div>
        <p class="calc-link-note">Want to run the numbers? Use the <a href="/calculators">free pricing calculators</a>.</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="guides-workflow-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Quoting &amp; invoicing</p>
          <h2 id="guides-workflow-heading" class="display-h2">Estimates, approvals, and getting paid</h2>
        </div>
        <ul class="trade-list">${renderRows(workflowGuides)}</ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="guides-pricing-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Job pricing by trade</p>
          <h2 id="guides-pricing-heading" class="display-h2">How to price common service jobs</h2>
        </div>
        <ul class="trade-list">${renderRows(pricingGuides)}</ul>
      </div>
    </section>

    ${seoCloseBand("Write and send your next estimate in minutes.")}
  `;

  return marketingShell({
    title: "Estimating, Pricing & Invoicing Guides — KovaQuote",
    description: "Practical guides for solo and small service businesses: how to write an estimate, price jobs by trade, get approval without an account, and follow up on unpaid invoices.",
    canonicalPath: "/guides",
    currentPath: "/guides",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Guides", path: "/guides" }], base),
    ],
  });
}

export function renderTemplatesIndexPage() {
  const base = canonicalBaseUrl();
  const templates = SEO_PAGES.filter((p) => p.section === "templates");
  const estimateTemplates = templates.filter((p) => p.slug.endsWith("-estimate"));
  const invoiceTemplates = templates.filter((p) => p.slug.endsWith("-invoice"));

  const renderRows = (items) =>
    items
      .map(
        (t, idx) => `<li class="trade-row"><a class="trade-link" href="${escapeHtml(t.path)}">
          <span class="trade-num mono">${String(idx + 1).padStart(2, "0")}</span>
          <span class="trade-name">${escapeHtml(t.h1)}</span>
          <span class="trade-detail">${escapeHtml(t.metaDescription)}</span>
          <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
        </a></li>`,
      )
      .join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="templates-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <span>Templates</span>
        </nav>
        <p class="eyebrow">Templates</p>
        <h1 id="templates-heading" class="hiw-statement">Free estimate and invoice templates by trade.</h1>
        <p class="hiw-sub">Line-item examples, common exclusions, and payment terms you can copy or customize in the free quote generator. Looking for plumbing, electrical, HVAC, or roofing quotes? See <a class="link-underlined" href="/quote-templates">Quote templates</a>.</p>
        <div class="close-actions">
          <a class="btn btn-primary" href="/free-quote-generator">Open the free quote generator</a>
          <a class="link-underlined" href="/quote-templates">All trade quote templates</a>
        </div>
        <p class="calc-link-note">Want to run the numbers? Use the <a href="/calculators">free pricing calculators</a>.</p>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="tmpl-est-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Estimate templates</p>
          <h2 id="tmpl-est-heading" class="display-h2">Estimate templates</h2>
        </div>
        <ul class="trade-list">${renderRows(estimateTemplates)}</ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="tmpl-inv-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Invoice templates</p>
          <h2 id="tmpl-inv-heading" class="display-h2">Invoice templates</h2>
        </div>
        <ul class="trade-list">${renderRows(invoiceTemplates)}</ul>
      </div>
    </section>

    ${seoCloseBand("Build a live estimate your customer can approve in one tap.")}
  `;

  return marketingShell({
    title: "Free Estimate & Invoice Templates by Trade — KovaQuote",
    description: "Free estimate and invoice templates for cleaning, handyman, lawn care, painting, pressure washing, window cleaning, gutter cleaning, and auto detailing.",
    canonicalPath: "/templates",
    currentPath: "/templates",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Templates", path: "/templates" }], base),
    ],
  });
}

export const SEO_COMPARE_PAGES = SEO_PAGES.filter((p) => p.section === "compare");

const TRADE_RELATED_PATHS = {
  cleaning: ["/guides/how-to-price-house-cleaning-jobs", "/templates/house-cleaning-invoice", "/guides/how-to-write-an-estimate"],
  handyman: ["/guides/how-to-price-handyman-jobs", "/templates/handyman-invoice", "/guides/estimate-vs-invoice"],
  landscaping: ["/templates/lawn-care-invoice", "/guides/how-to-write-an-estimate", "/guides/what-to-put-on-an-invoice"],
  painting: ["/guides/how-to-price-painting-jobs", "/templates/painting-invoice", "/guides/approve-estimate-no-account"],
  "pressure-washing": ["/guides/how-to-price-pressure-washing-jobs", "/templates/pressure-washing-invoice", "/guides/follow-up-unpaid-invoices"],
  "window-gutter": [
    "/guides/how-to-price-window-cleaning-jobs",
    "/templates/window-cleaning-estimate",
    "/templates/window-cleaning-invoice",
    "/templates/gutter-cleaning-estimate",
    "/templates/gutter-cleaning-invoice",
  ],
};

export function relatedSeoPagesForTrade(tradeSlug) {
  const paths = TRADE_RELATED_PATHS[tradeSlug] || [];
  return paths.map((p) => SEO_PAGES_BY_PATH.get(p)).filter(Boolean);
}

export function renderRelatedSeoBand(tradeSlug, heading = "Related guides and templates") {
  const items = relatedSeoPagesForTrade(tradeSlug);
  if (!items.length) return "";
  return `
    <section class="band band-paper qt-no-print" aria-label="${escapeHtml(heading)}">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Guides &amp; templates</p>
          <h2 class="display-h2">${escapeHtml(heading)}</h2>
        </div>
        <ul class="trade-list">
          ${items
            .map(
              (item, idx) => `<li class="trade-row"><a class="trade-link" href="${escapeHtml(item.path)}">
                <span class="trade-num mono">${String(idx + 1).padStart(2, "0")}</span>
                <span class="trade-name">${escapeHtml(item.h1)}</span>
                <span class="trade-detail">${escapeHtml(item.metaDescription)}</span>
                <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
              </a></li>`,
            )
            .join("")}
        </ul>
      </div>
    </section>
  `;
}
