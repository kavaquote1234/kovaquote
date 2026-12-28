import { marketingShell } from "../marketingShell.js";
import { screenPicture, orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { canonicalBaseUrl } from "../../lib/config.js";

const MECHANIC_BEATS = [
  {
    num: "01",
    title: "Build on site",
    body: "Tap in labor, parts, and quantities while the work is in front of you.",
    screen: "estimate",
    crop: "beat-crop-top",
    alt: "KovaQuote estimate draft on a phone showing line items for house wash and gutter clean",
  },
  {
    num: "02",
    title: "Send from your number",
    body: "Tap send to open your own texting app with the quote link ready.",
    screen: "estimate",
    crop: "beat-crop-bottom",
    alt: "KovaQuote estimate total and mark as sent button on a phone screen",
  },
  {
    num: "03",
    title: "Signed with no account",
    body: "Your customer opens the link, types their name, and taps approve.",
    screen: "approval",
    crop: "beat-crop-approval",
    alt: "Customer approval screen showing name input and approve estimate button",
  },
  {
    num: "04",
    title: "One tap to invoice",
    body: "Copy every approved line onto an invoice with your own payment methods.",
    screen: "invoice",
    crop: "beat-crop-invoice",
    alt: "KovaQuote invoice showing amount due and How to pay instructions for check, bank transfer, or Zelle",
  },
];

const TRADE_LINKS = [
  { num: "01", label: "Plumbing", detail: "Parts, labor, and callout fees priced before you pull a wrench.", href: "/industries/plumbing" },
  { num: "02", label: "Electrical", detail: "Panel work, fixtures, and troubleshooting signed on site.", href: "/industries/electrical" },
  { num: "03", label: "HVAC", detail: "Repair and replacement options sent from the truck.", href: "/industries/hvac" },
  { num: "04", label: "Landscaping", detail: "Cleanups, mulch, and hardscape bids by the yard or visit.", href: "/industries/landscaping" },
  { num: "05", label: "Cleaning", detail: "Room-by-room residential and move-out quotes.", href: "/industries/cleaning" },
];

export function renderHomePage() {
  const base = canonicalBaseUrl();
  const beatsHtml = MECHANIC_BEATS.map((beat, idx) => {
    const offsetClass = idx % 2 === 1 ? " mechanic-beat-offset" : "";
    const pic = screenPicture({ name: beat.screen, alt: beat.alt, className: `beat-img ${beat.crop}` });
    return `<article class="mechanic-beat${offsetClass}" data-reveal>
      <div class="beat-head">
        <span class="beat-num mono">${beat.num}</span>
        <h3 class="beat-title">${beat.title}</h3>
      </div>
      <p class="beat-body">${beat.body}</p>
      <figure class="beat-frame">${pic}</figure>
    </article>`;
  }).join("");

  const tradeRowsHtml = TRADE_LINKS.map((row) => `<li class="trade-row">
    <a class="trade-link" href="${row.href}">
      <span class="trade-num mono">${row.num}</span>
      <span class="trade-name">${row.label}</span>
      <span class="trade-detail">${row.detail}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");

  const heroPic = screenPicture({
    name: "estimate",
    alt: "KovaQuote estimate builder on a phone showing line items, total, and send button",
    eager: true,
  });
  const objectionPic = screenPicture({
    name: "approval",
    alt: "Customer view of Estimate 1042 from Northside Exterior Care with line items, total, and Approve estimate button",
    className: "objection-shot-img",
  });
  const moneyPic = screenPicture({
    name: "invoice",
    alt: "KovaQuote invoice showing amount due of $697.68 and How to pay instructions for check, bank transfer, or Zelle",
    className: "money-shot-img",
  });

  const bodyHtml = `
    <section class="hero-band band-paper" aria-labelledby="hero-heading">
      <div class="container">
        <div class="hero-grid">
          <div class="hero-copy">
            <p class="eyebrow">Built for solo and small businesses</p>
            <h1 id="hero-heading" class="display-h1 hero-title">Send a quote in 4&nbsp;minutes.</h1>
            <p class="lead hero-sub">KovaQuote is estimate and invoice software for your phone. Write the quote on site, text your customer a link they can approve with no account, and turn it into an invoice in one tap.</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/signup">Start a free quote</a>
              <a class="btn btn-secondary" href="/free-quote-generator">Try the quote builder without signing up</a>
              <a class="link-underlined" href="/how-it-works">See how it works</a>
            </div>
            <p class="hero-friction">Free for 5 quotes a month. No card.</p>
          </div>
          <div class="hero-media">
            <figure class="hero-shot-frame">${heroPic}</figure>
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
          <li>0% cut · any payment link or method</li>
        </ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="problem-heading">
      <div class="container">
        <div class="problem-col">
          <p class="eyebrow" id="problem-heading">The problem</p>
          <p class="problem-p">You quote a job in the driveway and promise to text the number tonight. By 8 p.m., three other calls came in and the notes are still on the dash.</p>
          <p class="problem-p">The homeowner already picked the crew that sent a clear price before lunch. Slow follow-up costs good tradespeople more work than price ever does.</p>
          <p class="problem-p">A small business does not need a massive dispatch suite just to price work. KovaQuote stays simple, easy to use on any phone, and takes four minutes.</p>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="mechanic-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Four steps on one phone</p>
          <h2 id="mechanic-heading" class="display-h2">From driveway walkthrough to paid invoice.</h2>
        </div>
        <div class="mechanic-track">${beatsHtml}</div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="objection-heading">
      <div class="container">
        <div class="objection-split">
          <div class="objection-claim">
            <p class="eyebrow">What your customer sees</p>
            <h2 id="objection-heading" class="display-h2">Built on a phone. Reads like a proper bid.</h2>
          </div>
          <div class="objection-mechanism">
            <p>Your business name sits at the top of every quote, with clean line items and clear tax totals.</p>
            <p>Customers never create an account or download an app. They review, approve, request changes, or save a PDF in two taps.</p>
            <p>Every approval records a timestamped snapshot so scope stays settled before the work starts.</p>
          </div>
        </div>
        <figure class="objection-bleed-frame" data-reveal>
          <div class="objection-shot-wrap">${objectionPic}</div>
          <figcaption class="objection-caption mono">Customer link /e/token &mdash; zero login required, print-ready PDF included.</figcaption>
        </figure>
      </div>
    </section>

    <section class="band band-ink money-band" aria-labelledby="money-heading">
      <div class="container">
        <div class="money-grid">
          <div class="money-copy">
            <p class="eyebrow">Getting paid</p>
            <h2 id="money-heading" class="display-h2 money-title">Keep 100% of every invoice.</h2>
            <p class="money-lead">Approved quotes turn into invoices in one tap (or create a standalone invoice anytime). Add any payment option or custom payment link — Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR code, custom URL, check, cash, or bank transfer — with a 0% invoice cut.</p>
            <p class="money-body">Your customer pays you directly. KovaQuote takes 0% of your invoice and never holds your money. When funds land, tap mark paid and track anything overdue oldest first.</p>
            <div class="money-stat">
              <span class="money-stat-num mono">0%</span>
              <span class="money-stat-label">Payment processing cut taken by KovaQuote</span>
            </div>
            <div class="money-link-row">
              <a class="link-underlined link-on-dark" href="/features/payments">See how direct payments work</a>
            </div>
          </div>
          <div class="money-media">
            <figure class="money-shot-frame" data-reveal>${moneyPic}</figure>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="customer-quote-heading">
      <div class="container">
        <p class="eyebrow" id="customer-quote-heading">Simple on purpose</p>
        <div class="limits-grid limits-grid-3 simple-grid">
          <div class="limit-item">
            <h3 class="limit-title">Send from the truck</h3>
            <p class="limit-body">Build the quote on your phone and text the link from your own number before you leave the driveway.</p>
          </div>
          <div class="limit-item">
            <h3 class="limit-title">Approved on any phone</h3>
            <p class="limit-body">Your customer opens the link, types a name, and taps approve. No account and no app download.</p>
          </div>
          <div class="limit-item">
            <h3 class="limit-title">One tap to invoice</h3>
            <p class="limit-body">Turn an approved quote into an invoice in one tap, with the payment methods you already use.</p>
          </div>
        </div>
        <div class="simple-grid-link"><a class="link-underlined" href="/customers">See trade workflows</a></div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="trades-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">Working in a trade?</p>
          <h2 id="trades-heading" class="display-h2">Built for crews that price on site.</h2>
        </div>
        <ul class="trade-list">${tradeRowsHtml}</ul>
        <div style="margin-top:var(--s-24);"><a class="link-underlined" href="/industries">See all 18 trades &rarr;</a></div>
      </div>
    </section>

    <section class="band band-paper pricing-teaser-band" aria-labelledby="pricing-teaser-heading">
      <div class="container">
        <div class="pricing-teaser-inner">
          <div>
            <p class="eyebrow" id="pricing-teaser-heading">Pricing</p>
            <p class="pricing-teaser-line">Free for 5 quotes a month forever. Unlimited quotes and invoices for <span class="mono">$19/month</span> or <span class="mono">$149/year</span>.</p>
          </div>
          <a class="link-underlined" href="/pricing">See full pricing</a>
        </div>
      </div>
    </section>

    <section class="band band-paper settings-band" aria-labelledby="settings-heading">
      <div class="container">
        <div class="settings-head">
          <p class="eyebrow">Settings</p>
          <h2 id="settings-heading" class="display-h2">Works out of the box. Tweak it when you want.</h2>
          <p class="settings-lead">Nothing in Settings is required to send your first quote. When you want things set up your way, it is all in one place.</p>
        </div>
        <div class="limits-grid settings-grid">
          <div class="limit-item">
            <h3 class="limit-title">Your customer messages</h3>
            <p class="limit-body">Keep the standard text and email, or write your own once and use it every time. Texts and emails are set separately, and you choose what each one shows: price, job site, estimate or invoice number, valid-until or due date, business phone, job title or notes, and the link.</p>
          </div>
          <div class="limit-item">
            <h3 class="limit-title">Send from the app you use</h3>
            <p class="limit-body">On any estimate or invoice, send through iMessage, Android Messages, Messenger, WhatsApp, or email, or copy the message. You can also change the wording for just that one send.</p>
          </div>
          <div class="limit-item">
            <h3 class="limit-title">Saved prices</h3>
            <p class="limit-body">Save the prices you use again and again, with a unit like hr or sq ft, and add them to the next estimate without retyping.</p>
          </div>
          <div class="limit-item">
            <h3 class="limit-title">Your business details</h3>
            <p class="limit-body">Add your business phone, write your own payment instructions, and set your time zone so a valid-until date ends at midnight where you work. Export your estimates and invoices to CSV from the same page.</p>
          </div>
        </div>
        <p class="settings-homescreen">You can also keep KovaQuote on your home screen like a regular app. On iPhone, tap Share in Safari, then Add to Home Screen. On Android, choose Install app or Add to Home screen. No App Store download needed.</p>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="close-heading" class="display-h2 close-title">Quote the next job from the truck.</h2>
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
    title: "KovaQuote — Send a quote in 4 minutes from your phone",
    description: "Build a quote on site from your phone, text one link, and get it signed with no customer account. Free for 5 quotes a month.",
    canonicalPath: "/",
    currentPath: "/",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "KovaQuote",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        url: `${base}/`,
        description: "Phone-first quoting app for solo and small service businesses. Build a quote on site, text one link, get it signed with no customer account, and turn it into an invoice with 0% fees.",
        image: `${base}/og/kovaquote-og.png`,
        publisher: { "@type": "Organization", name: "KovaQuote", url: base },
        offers: [
          { "@type": "Offer", price: "0", priceCurrency: "USD", name: "Free" },
          { "@type": "Offer", price: "19", priceCurrency: "USD", name: "Unlimited Monthly" },
          { "@type": "Offer", price: "149", priceCurrency: "USD", name: "Unlimited Yearly" },
        ],
      },
      breadcrumbJsonLd([{ name: "Home", path: "/" }], base),
    ],
    preloadHeroImage: true,
  });
}
