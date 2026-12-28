import { marketingShell } from "../marketingShell.js";
import { QUOTE_TEMPLATES, findQuoteTemplate } from "./quoteTemplates.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseMoney(value) {
  const n = Number(String(value || "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function parseQty(value) {
  const n = Number(String(value || "").replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function sampleLinesForTemplate(tpl) {
  return (tpl.rows || [])
    .filter((row) => !/^(tax|material tax)\b/i.test(String(row[0] || "").trim()))
    .map(([desc, qty, unit, amount]) => {
      const q = parseQty(qty);
      const line = parseMoney(amount);
      const unitPrice = q > 0 ? line / q : line;
      return {
        description: String(desc || "").slice(0, 200),
        qty: String(qty || "1").replace(/,/g, ""),
        unit: String(unit || "").slice(0, 24),
        price: unitPrice.toFixed(2),
      };
    });
}

const CALCULATOR_FOR_GENERATOR = {
  "pressure-washing": "pressure-washing",
  cleaning: "house-cleaning",
  landscaping: "lawn-care",
  painting: "painting",
  handyman: "handyman",
};

export function renderFreeQuoteGeneratorPage({ trade = "", loggedIn = false } = {}) {
  const selected = trade && findQuoteTemplate(trade) ? trade : "plumbing";
  const tpl = findQuoteTemplate(selected);
  const tradePath = trade ? "/free-quote-generator/" + trade : "/free-quote-generator";
  const title = trade ? "Free " + tpl.trade.toLowerCase() + " quote generator" : "Free quote generator";
  const description = trade
    ? "Build a " + tpl.trade.toLowerCase() + " quote in your browser with sample line items, live totals, and a printable client preview. No signup required."
    : "Build a service quote in your browser with sample line items by trade, live totals, and a printable client preview. No signup required.";

  const options = QUOTE_TEMPLATES.map((t) =>
    '<option value="' + escapeHtml(t.slug) + '"' + (t.slug === selected ? " selected" : "") + ">" + escapeHtml(t.trade) + "</option>"
  ).join("");

  const presets = QUOTE_TEMPLATES.map((t) => {
    const lines = sampleLinesForTemplate(t).map((line) =>
      '<div data-sample-line data-desc="' + escapeHtml(line.description) + '" data-qty="' + escapeHtml(line.qty) + '" data-unit="' + escapeHtml(line.unit) + '" data-price="' + escapeHtml(line.price) + '"></div>'
    ).join("");
    return '<div data-preset="' + escapeHtml(t.slug) + '" data-trade-name="' + escapeHtml(t.trade) + '" hidden>' +
      '<span data-exclusion>' + escapeHtml(t.exclusions || "") + "</span>" + lines + "</div>";
  }).join("");

  const ctaHref = loggedIn
    ? "/estimates/new?from=generator"
    : "/signup?from=generator&utm_source=site&utm_medium=generator";

  const bodyHtml = [
    '<link rel="stylesheet" href="/generator.css">',
    '<section class="gen-page" id="quote-generator" data-trade="' + escapeHtml(selected) + '" data-trade-locked="' + (trade ? "1" : "0") + '" data-logged-in="' + (loggedIn ? "1" : "0") + '">',
    '<div class="container">',
    '<p class="eyebrow">No signup needed</p>',
    '<h1 class="display-h1 gen-title">' + escapeHtml(trade ? "Free " + tpl.trade + " quote generator" : "Free quote generator") + '</h1>',
    '<p class="lead">Build a quote on this page, preview what your client would see, and print it. Starting line items are sample / example data from the KovaQuote quote templates. Change them to match your job.</p>',
    (CALCULATOR_FOR_GENERATOR[selected] && trade ? '<p class="calc-link-note">Need a price first? Try the <a href="/calculators/' + CALCULATOR_FOR_GENERATOR[selected] + '">pricing calculator</a>.</p>' : ''),
    '<div class="gen-layout">',
    '<form class="gen-editor" id="gen-form" autocomplete="off">',
    '<div class="field"><label for="gen-trade">Trade</label><select id="gen-trade" name="trade">' + options + '</select></div>',
    '<div class="field"><label for="gen-business">Business name</label><input id="gen-business" name="business_name" maxlength="120" placeholder="Your business name"></div>',
    '<div class="gen-lines-head"><h2>Line items</h2><p class="gen-sample-note" id="gen-sample-note">Sample / example data</p></div>',
    '<div id="gen-lines" class="gen-lines"></div>',
    '<button type="button" class="btn btn-secondary" id="gen-add-line">Add line</button>',
    '<div class="field"><label for="gen-not-included">Not included (optional)</label><textarea id="gen-not-included" name="not_included" maxlength="500" rows="3"></textarea></div>',
    '<div class="field"><label for="gen-deposit">Deposit % (optional)</label><input id="gen-deposit" name="deposit_percent" inputmode="decimal" maxlength="6" placeholder="e.g. 25"></div>',
    '<div class="gen-live-total"><span>Live total</span><strong id="gen-live-total" class="num">$0.00</strong></div>',
    '<div class="gen-actions">',
    '<a class="btn btn-primary" id="gen-send" href="' + escapeHtml(ctaHref) + '">Send this quote as a live e-sign link (free, no card)</a>',
    '<button type="button" class="btn btn-secondary" id="gen-print">Print or save PDF</button>',
    '</div>',
    '<p class="hero-friction">Printing is free and does not need an account. Sending a live e-sign link uses a KovaQuote account.</p>',
    '</form>',
    '<div class="gen-preview-wrap">',
    '<p class="gen-preview-label">Client preview</p>',
    '<article class="doc-card public-doc gen-preview" id="gen-preview">',
    '<div class="gen-preview-brand"><img src="/logo-mark.svg" alt="" width="32" height="32"><span>KovaQuote</span></div>',
    '<div class="doc-kicker" id="gen-preview-business">Your business name</div>',
    '<div class="doc-meta">Estimate · Sample / example data</div>',
    '<h2 id="gen-preview-title">Quote</h2>',
    '<div class="doc-lines" id="gen-preview-lines"></div>',
    '<div class="doc-totals" id="gen-preview-totals"></div>',
    '<p id="gen-preview-excluded" class="gen-excluded" hidden></p>',
    '</article>',
    '</div>',
    '</div>',
    '<div id="gen-presets" hidden>' + presets + '</div>',
    '</div>',
    '</section>',
    '<script src="/generator.js" defer></script>',
  ].join("\n");

  return marketingShell({
    title,
    description,
    canonicalPath: tradePath,
    currentPath: "/free-quote-generator",
    bodyHtml,
  });
}
