import { APP_NAME, FREE_ESTIMATE_LIMIT } from "../lib/config.js";
import { escapeHtml } from "../lib/security.js";

export const DESIGN_VERSIONS = [
  { n: 1, slug: "pine-copper", name: "Pine & Copper", blurb: "Warm paper, forest ink, copper actions." },
  { n: 2, slug: "midnight-glass", name: "Midnight Glass", blurb: "Dark glass panels and cool light." },
  { n: 3, slug: "editorial-mono", name: "Editorial Mono", blurb: "Magazine type, black rules, quiet paper." },
  { n: 4, slug: "swiss-grid", name: "Swiss Grid", blurb: "Strict columns, red index marks, lots of air." },
  { n: 5, slug: "soft-aurora", name: "Soft Aurora", blurb: "Pastel light, rounded pills, gentle motion." },
  { n: 6, slug: "carbon-lime", name: "Carbon Lime", blurb: "Near-black surfaces and a lime signal." },
  { n: 7, slug: "warm-clay", name: "Warm Clay", blurb: "Terracotta shapes and sunlit cream." },
  { n: 8, slug: "ocean-air", name: "Ocean Air", blurb: "Open cyan bands and a light horizon." },
  { n: 9, slug: "neo-brutal", name: "Neo Brutal Pop", blurb: "Hard edges, offset shadows, loud type." },
  { n: 10, slug: "luxe-noir", name: "Luxe Noir", blurb: "Black field, gold line, cinematic photo." },
];

const THEMES = {
  1: { bg: "#f4efe6", ink: "#1b2420", accent: "#9e5124", card: "#fffdf9", font: "Instrument Serif, serif", sans: "Manrope, sans-serif", layout: "split" },
  2: { bg: "#0d1218", ink: "#f4f7fb", accent: "#7dd3fc", card: "#17202b", font: "Manrope, sans-serif", sans: "Manrope, sans-serif", layout: "center" },
  3: { bg: "#f7f4ee", ink: "#111111", accent: "#111111", card: "#ffffff", font: "Instrument Serif, serif", sans: "Manrope, sans-serif", layout: "editorial" },
  4: { bg: "#f3f3f1", ink: "#111111", accent: "#d7261e", card: "#ffffff", font: "Manrope, sans-serif", sans: "Manrope, sans-serif", layout: "grid" },
  5: { bg: "#f6f1ff", ink: "#24184a", accent: "#5b3fd6", card: "#ffffff", font: "Manrope, sans-serif", sans: "Manrope, sans-serif", layout: "soft" },
  6: { bg: "#101410", ink: "#e7f5d8", accent: "#b6f25c", card: "#171c17", font: "Manrope, sans-serif", sans: "Manrope, sans-serif", layout: "carbon" },
  7: { bg: "#f3e4d4", ink: "#3b2418", accent: "#c45c32", card: "#fff6ec", font: "Instrument Serif, serif", sans: "Manrope, sans-serif", layout: "clay" },
  8: { bg: "#eef7f8", ink: "#12343b", accent: "#0f7c8a", card: "#ffffff", font: "Manrope, sans-serif", sans: "Manrope, sans-serif", layout: "ocean" },
  9: { bg: "#f4e14d", ink: "#111111", accent: "#111111", card: "#ffffff", font: "Manrope, sans-serif", sans: "Manrope, sans-serif", layout: "brutal" },
  10: { bg: "#090909", ink: "#f7f1e6", accent: "#d4b483", card: "#1a1a1a", font: "Instrument Serif, serif", sans: "Manrope, sans-serif", layout: "noir" },
};

function estimateMock() {
  return `<div class="card estimate-mock">
    <p>KovaQuote</p>
    <strong>Sample Service Co</strong>
    <p>Estimate #1042 · Sent</p>
    <p>Prepared for Jordan Hale</p>
    <p>Service visit · 2 hr × $90.00</p>
    <p><strong>Total $180.00</strong></p>
    <p>The customer approves from this page. No account is needed.</p>
  </div>`;
}

function steps() {
  return [
    ["01", "Write the estimate", "Add the work and prices on your phone."],
    ["02", "Send the link", "Open your own texting app with the message filled in."],
    ["03", "Customer approves", "No account. Approve or request changes."],
    ["04", "Turn it into an invoice", "One tap carries every line over."],
    ["05", "Customer pays you directly", "The invoice shows the business payment instructions."],
    ["06", "Owner marks it paid", "When the money arrives, the owner marks the invoice paid."],
    ["07", "One list", "Accepted, unpaid, and paid stay on one list."],
  ]
    .map(
      ([n, t, d]) => `<li><span class="num">${n}</span><div><strong>${t}</strong><p>${d}</p></div></li>`,
    )
    .join("");
}

export function renderDesignGallery() {
  const cards = DESIGN_VERSIONS.map(
    (d) => `<a class="design-pick" href="/designs/${d.n}">
      <span class="design-num">${d.n}</span>
      <strong>${escapeHtml(d.name)}</strong>
      <span>${escapeHtml(d.blurb)}</span>
    </a>`,
  ).join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Design drafts · ${APP_NAME}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="stylesheet" href="/styles.css">
</head>
<body class="design-gallery-page">
  <main class="design-gallery">
    <p class="eyebrow">KovaQuote</p>
    <h1>Ten design drafts</h1>
    <p class="page-lead">Browse versions 1 through 10. The live site stays on the current design until one is picked.</p>
    <div class="design-pick-grid">${cards}</div>
    <p><a href="/welcome">Back to the current site</a></p>
  </main>
</body>
</html>`;
}

export function renderDesignVersion(n) {
  const meta = DESIGN_VERSIONS.find((d) => d.n === n);
  const theme = THEMES[n];
  if (!meta || !theme) return null;
  const dark = ["#0d1218", "#101410", "#090909"].includes(theme.bg);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>${APP_NAME} design ${n}: ${escapeHtml(meta.name)}</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Manrope:wght@400;600;800&display=swap" rel="stylesheet">
  <style>
    :root { --bg:${theme.bg}; --ink:${theme.ink}; --accent:${theme.accent}; --card:${theme.card}; }
    * { box-sizing: border-box; }
    body { margin:0; background:var(--bg); color:var(--ink); font-family:${theme.sans}; }
    a { color: inherit; }
    .wrap { width:min(1120px, calc(100% - 32px)); margin:0 auto; }
    header { display:flex; justify-content:space-between; align-items:center; padding:22px 0; gap:16px; }
    .brand { font-weight:800; letter-spacing:-0.03em; text-decoration:none; }
    nav { display:flex; gap:14px; flex-wrap:wrap; font-size:14px; }
    h1,h2 { font-family:${theme.font}; letter-spacing:-0.03em; line-height:0.95; }
    h1 { font-size: clamp(42px, 8vw, 84px); margin: 12px 0 16px; }
    .hero { display:grid; gap:28px; padding: 12px 0 48px; }
    .estimate-mock { background: var(--card); padding: 22px; border-radius: ${n === 9 ? "0" : "28px"}; }
    .lead { font-size: 18px; line-height: 1.55; max-width: 38rem; color: var(--ink); }
    .actions { display:flex; gap:12px; flex-wrap:wrap; margin-top: 22px; }
    .btn { display:inline-flex; align-items:center; justify-content:center; min-height:48px; padding:0 18px; border-radius:${n === 9 ? "0" : "999px"}; text-decoration:none; font-weight:700; border:2px solid var(--ink); }
    .btn-fill { background:var(--accent); color:${dark || n === 4 || n === 9 ? (n === 6 ? "#101410" : "#fff") : "#fff"}; border-color: transparent; }
    ${n === 1 || n === 7 || n === 10 ? ".btn-fill { color:#fff; }" : ""}
    ${n === 6 ? ".btn-fill { color:#101410; }" : ""}
    ${n === 9 ? ".btn { box-shadow: 6px 6px 0 #111; } .estimate-mock, .card, li { border: 3px solid #111; }" : ""}
    ${n === 4 ? ".hero, .band { border-top: 2px solid #111; } .num { color: var(--accent); }" : ""}
    ${n === 3 ? "h1 { font-size: clamp(52px, 10vw, 108px); } .hero { grid-template-columns: 1.1fr 0.9fr; }" : ""}
    ${n === 10 ? ".hero { position:relative; } h1 { font-style: italic; }" : ""}
    ${n === 5 ? ".estimate-mock, .card, li { border-radius: 32px; } body { background: radial-gradient(circle at 20% 10%, #ffd6f3, transparent 30%), radial-gradient(circle at 80% 0%, #c9f3ff, transparent 28%), var(--bg); }" : ""}
    ${n === 8 ? ".band { background: linear-gradient(180deg, #d7eef1, transparent); }" : ""}
    ${n === 2 ? ".card, li, .price { border:1px solid rgba(255,255,255,0.16); color:#f4f7fb; } .btn { color:#f4f7fb; border-color:#f4f7fb; } .btn-fill { color:#0d1218; background:#7dd3fc; }" : ""}
    ${n === 10 ? ".btn { color:#f7f1e6; border-color:#d4b483; } .btn-fill { background:#d4b483; color:#090909; }" : ""}
    ${n === 6 ? ".btn { color:#e7f5d8; border-color:#b6f25c; }" : ""}
    ${n === 3 ? ".hero { border-bottom: 1px solid #111; padding-bottom: 36px; } .estimate-mock { border-radius: 0; }" : ""}
    ${n === 7 ? ".estimate-mock { border-radius: 40px 12px 40px 12px; }" : ""}
    ${n === 8 ? ".hero { background: #d7eef1; padding: 28px; border-radius: 28px; }" : ""}
    .band { padding: 48px 0; }
    ol { list-style:none; padding:0; display:grid; gap:12px; }
    li, .card, .price { background: var(--card); padding: 16px 18px; border-radius: ${n === 9 || n === 10 ? "0" : "18px"}; }
    li { display:grid; grid-template-columns: 48px 1fr; gap: 12px; align-items:start; }
    .prices { display:grid; gap:12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
    .price strong { display:block; font-size: 32px; margin: 6px 0; }
    .photo { margin-top: 18px; }
    .draft-bar { position: sticky; top:0; z-index: 5; background: var(--ink); color: var(--bg); padding: 10px 16px; display:flex; justify-content:space-between; gap:12px; font-size: 14px; }
    @media (min-width: 880px) {
      .hero { grid-template-columns: ${theme.layout === "center" || theme.layout === "soft" ? "1fr" : "1.05fr 0.95fr"}; align-items:center; }
      ${theme.layout === "center" || theme.layout === "soft" ? ".hero { text-align:center; } .lead, .actions { margin-left:auto; margin-right:auto; } .actions { justify-content:center; }" : ""}
      ol { grid-template-columns: 1fr 1fr; }
    }
  </style>
</head>
<body>
  <div class="draft-bar"><span>Design ${n} of 10 · ${escapeHtml(meta.name)}</span><a href="/designs">All drafts</a></div>
  <div class="wrap">
    <header>
      <a class="brand" href="/designs/${n}"><img src="/logo-mark.svg" alt="" width="28" height="28" style="vertical-align:middle;margin-right:8px;border-radius:8px">${APP_NAME}</a>
      <nav>
        <a href="#flow">How it works</a>
        <a href="#pricing">Pricing</a>
        <a href="/login">Log in</a>
        <a href="/signup">Start free</a>
      </nav>
    </header>
    <section class="hero">
      <div>
        <p>Free to try · ${FREE_ESTIMATE_LIMIT} estimates a month · For many kinds of service businesses</p>
        <h1>Estimates and invoices. Nothing else.</h1>
        <p class="lead">For cleaners, landscapers, handymen, painters, photographers, tutors, and repair shops. Write an estimate on your phone, send a link, and let the customer approve with no account. Your customer pays you directly. You mark the invoice paid.</p>
        <div class="actions">
          <a class="btn btn-fill" href="/signup">Start free</a>
          <a class="btn" href="/pricing">See pricing</a>
        </div>
      </div>
      ${estimateMock()}
    </section>
    <section class="band" id="flow">
      <h2>From estimate to paid.</h2>
      <ol>${steps()}</ol>
    </section>
    <section class="band" id="pricing">
      <h2>Free, Monthly, and Yearly.</h2>
      <div class="prices">
        <article class="price"><span>Free</span><strong>$0</strong><p>${FREE_ESTIMATE_LIMIT} estimates each month.</p></article>
        <article class="price"><span>Monthly</span><strong>$19</strong><p>Unlimited. Billed monthly.</p></article>
        <article class="price"><span>Yearly</span><strong>$149</strong><p>Unlimited. Billed yearly.</p></article>
      </div>
    </section>
  </div>
</body>
</html>`;
}
