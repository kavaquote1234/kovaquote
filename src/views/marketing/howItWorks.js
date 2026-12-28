import { marketingShell } from "../marketingShell.js";
import { screenPicture, orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { canonicalBaseUrl } from "../../lib/config.js";

const STAGES = [
  {
    num: "01",
    name: "Build",
    duration: "~90 SEC",
    heading: "Tap in the job while you stand in the driveway.",
    body: "Open New estimate on your phone. Add the customer name, job title, and line items with quantities and units. Saved prices in Settings fill in common work fast.",
    skips: "Skips: scribbling measurements on a clipboard and retyping them at 9 p.m.",
    screen: "estimate",
    crop: "hiw-crop-build",
    alt: "KovaQuote estimate draft showing customer name and line items",
  },
  {
    num: "02",
    name: "Price",
    duration: "~60 SEC",
    heading: "Check subtotal, tax, and valid-until date in one view.",
    body: "KovaQuote totals every line and applies your tax rate as you type. Autosave keeps the draft intact if a call interrupts you mid-quote.",
    skips: "Skips: calculator mistakes and spreadsheets that do not fit a phone screen.",
    screen: "estimate",
    crop: "hiw-crop-price",
    alt: "KovaQuote estimate subtotal, 7.5% tax, and $697.68 total on a phone",
  },
  {
    num: "03",
    name: "Send",
    duration: "~15 SEC",
    heading: "Text one clean link from your own phone number.",
    body: "Tap Send by text. Your own texting app opens with a short message and the private quote link ready. KovaQuote does not send texts or emails behind your back.",
    skips: "Skips: random short-code texts that homeowners ignore as spam.",
    screen: "estimate",
    crop: "hiw-crop-send",
    alt: "KovaQuote estimate screen with Edit estimate and Mark as sent buttons",
  },
  {
    num: "04",
    name: "Sign",
    duration: "~30 SEC",
    heading: "Your customer approves with no account and no app.",
    body: "They open the link, read the scope, type their name, and tap Approve estimate. They can also request changes, decline, or print a PDF. Every approval locks a timestamped snapshot.",
    skips: "Skips: vague yes texts and arguments over what was included.",
    screen: "approval",
    crop: "hiw-crop-sign",
    alt: "Customer estimate approval page showing name input and Approve estimate button",
  },
  {
    num: "05",
    name: "Get paid",
    duration: "1 TAP",
    heading: "Turn the signed quote into a zero-fee invoice.",
    body: "One tap copies every approved line onto an invoice (or create a standalone invoice anytime) with your payment instructions. Add any payment option or custom payment link — Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR code, custom URL, check, cash, or bank transfer — with a 0% invoice cut.",
    skips: "Skips: losing 2.9% plus 30 cents on every job and rewriting invoices from scratch.",
    screen: "invoice",
    crop: "hiw-crop-paid",
    alt: "KovaQuote invoice showing $697.68 amount due and How to pay instructions for check, bank transfer, or Zelle",
  },
];

const HONEST_LIMITS = [
  {
    title: "No calendar or dispatch bloat",
    body: "KovaQuote does not run your schedule, GPS tracking, or crew routing. Keep the calendar you already use.",
  },
  {
    title: "No 2.9% payment processing cut",
    body: "KovaQuote does not process customer cards or hold funds. Customers pay you directly and you mark the invoice paid.",
  },
  {
    title: "No automated spam texts or emails",
    body: "KovaQuote does not send texts or emails for you. Every send and follow-up opens your own texting app from your real number.",
  },
  {
    title: "No forced customer login or reset emails",
    body: "Customers sign from one link with no account. For your own account, password resets use the recovery code shown at signup or in Settings.",
  },
];

export function renderHowItWorksPage() {
  const base = canonicalBaseUrl();
  const stagesHtml = STAGES.map((stage, idx) => {
    const flip = idx % 2 === 1 ? " stage-row-flip" : "";
    const pic = screenPicture({
      name: stage.screen,
      alt: stage.alt,
      eager: idx === 0,
      className: `hiw-img ${stage.crop}`,
    });
    return `<article class="stage-row${flip}" data-reveal>
      <div class="stage-copy">
        <div class="stage-header">
          <span class="stage-num-bg" aria-hidden="true">${stage.num}</span>
          <div class="stage-meta">
            <span class="stage-tag mono">${stage.num} &middot; ${stage.name}</span>
            <span class="stage-duration mono">${stage.duration}</span>
          </div>
          <h2 class="stage-heading display-h2">${stage.heading}</h2>
        </div>
        <p class="stage-body">${stage.body}</p>
        <p class="stage-skips mono">${stage.skips}</p>
      </div>
      <div class="stage-media">
        <figure class="stage-frame">${pic}</figure>
      </div>
    </article>`;
  }).join("");

  const limitsHtml = HONEST_LIMITS.map((item) => `<div class="limit-item">
    <h3 class="limit-title">${item.title}</h3>
    <p class="limit-body">${item.body}</p>
  </div>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="hiw-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <span>How it works</span>
        </nav>
        <h1 id="hiw-heading" class="hiw-statement">Five steps from driveway walkthrough to paid invoice, all on one phone.</h1>
        <p class="lead hiw-lead">Write the price on site, text one link from your own number, get a signed approval with no customer account, and convert it to a zero-fee invoice in one tap.</p>
      </div>
    </section>

    <section class="band band-raised hiw-stages-band" aria-label="Five workflow stages">
      <div class="container">
        <div class="stage-list">${stagesHtml}</div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="limits-heading">
      <div class="container">
        <div class="focus-block limits-box">
          <p class="eyebrow">Honest boundaries</p>
          <h2 id="limits-heading" class="display-h2 limits-heading">What KovaQuote does not do.</h2>
          <p class="limits-intro">Small crews quit bloated software because it tries to run everything. Here is what we leave out on purpose.</p>
          <div class="limits-grid">${limitsHtml}</div>
        </div>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="hiw-close-heading">
      <div class="container">
        <div class="close-inner">
          <p class="eyebrow">Permanent free plan</p>
          <h2 id="hiw-close-heading" class="display-h2 close-title">Test the full flow on your next five jobs.</h2>
          <p class="lead">Free for 5 quotes a month forever. Upgrade to Unlimited for $19/month or $149/year when your volume grows.</p>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="link-underlined" href="/pricing">Compare Free and Unlimited</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "How KovaQuote works — phone quote to paid invoice",
    description: "See all 5 steps from driveway quote to paid invoice. Build on your phone, text one link, get signed with no account, and keep 100% of every job.",
    canonicalPath: "/how-it-works",
    currentPath: "/how-it-works",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "How it works", path: "/how-it-works" },
      ], base),
      {
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: "How to send a quote and get paid with KovaQuote",
        description: "Five steps from driveway walkthrough to paid invoice, all on one phone.",
        step: STAGES.map((stage, idx) => ({
          "@type": "HowToStep",
          position: idx + 1,
          name: stage.name,
          text: `${stage.heading} ${stage.body}`,
          url: `${base}/how-it-works`,
        })),
      },
    ],
    preloadHeroImage: true,
  });
}
