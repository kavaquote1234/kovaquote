import { marketingShell } from "../marketingShell.js";
import { screenPicture, orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";

const FEATURE_ROWS = [
  {
    num: "01",
    slug: "quotes",
    name: "Quotes",
    summary: "Build line-item quotes on site with saved prices, autosave, and two-tap customer approval.",
    href: "/features/quotes",
  },
  {
    num: "02",
    slug: "invoicing",
    name: "Invoicing",
    summary: "Turn any signed estimate into a ready invoice in one tap with zero retyping.",
    href: "/features/invoicing",
  },
  {
    num: "03",
    slug: "payments",
    name: "Direct payments",
    summary: "Add any payment option or custom payment link (Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR, check, cash, ACH) and keep 100% of every job.",
    href: "/features/payments",
  },
  {
    num: "04",
    slug: "follow-up",
    name: "Follow-up",
    summary: "See open invoices oldest first and text reminders from your own phone number in one tap.",
    href: "/features/follow-up",
  },
];

const LEFT_OUT = [
  {
    title: "No scheduling or GPS dispatch",
    body: "KovaQuote stays out of your calendar and truck routing. Keep the calendar you already know.",
  },
  {
    title: "No 2.9% payment processing cut",
    body: "We do not process customer cards or hold payouts. Your customer pays you directly.",
  },
  {
    title: "No automated spam drips",
    body: "We never text or email your customers behind your back. Every message comes from your real number.",
  },
];

export function renderFeaturesHubPage() {
  const base = canonicalBaseUrl();
  const rowsHtml = FEATURE_ROWS.map((row) => `<li class="trade-row">
    <a class="trade-link" href="${row.href}">
      <span class="trade-num mono">${row.num}</span>
      <span class="trade-name">${row.name}</span>
      <span class="trade-detail">${row.summary}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");

  const leftOutHtml = LEFT_OUT.map((item) => `<div class="limit-item">
    <h3 class="limit-title">${item.title}</h3>
    <p class="limit-body">${item.body}</p>
  </div>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="features-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <span>Features</span>
        </nav>
        <h1 id="features-heading" class="hiw-statement">Four tools to price the work, get it signed, and get paid.</h1>
        <p class="lead hiw-lead">Built for solo and small businesses working off a phone between jobs. Simple to learn, zero bloated menus.</p>
      </div>
    </section>

    <section class="band band-raised" aria-label="Feature directory">
      <div class="container">
        <ul class="trade-list">${rowsHtml}</ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="left-out-heading">
      <div class="container">
        <div class="focus-block limits-box">
          <p class="eyebrow">Deliberate scope</p>
          <h2 id="left-out-heading" class="display-h2 limits-heading">What KovaQuote deliberately leaves out.</h2>
          <p class="limits-intro">Every screen you do not need slows down a quote in the driveway. Here is what we keep out of the app.</p>
          <div class="limits-grid limits-grid-3">${leftOutHtml}</div>
        </div>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="features-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="features-close-heading" class="display-h2 close-title">Try all four tools on your next five jobs.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="link-underlined" href="/pricing">See pricing</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Features — Phone quoting, invoicing, and 0% direct pay | KovaQuote",
    description: "Explore all 4 shipped KovaQuote tools: phone quoting, 1-tap invoicing, 0%-fee direct payments, and oldest-first SMS follow-up. Free for 5 quotes a month.",
    canonicalPath: "/features",
    currentPath: "/features",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Features", path: "/features" },
      ], base),
    ],
  });
}

function renderOtherFeaturesNav(currentSlug) {
  const others = FEATURE_ROWS.filter((r) => r.slug !== currentSlug);
  return others.map((row) => `<li class="trade-row">
    <a class="trade-link" href="${row.href}">
      <span class="trade-num mono">${row.num}</span>
      <span class="trade-name">${row.name}</span>
      <span class="trade-detail">${row.summary}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");
}

function renderQuotesFeature(base) {
  const estimatePic = screenPicture({
    name: "estimate",
    alt: "KovaQuote estimate editor showing line items, tax calculation, and total on a phone",
    eager: true,
    className: "feat-shot-img",
  });
  const approvalPic = screenPicture({
    name: "approval",
    alt: "Customer approval screen with name field, Approve estimate button, and Request changes box",
    className: "feat-shot-img",
  });

  const bodyHtml = `
    <section class="feat-hero band-paper" aria-labelledby="feat-quotes-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/features">Features</a><span aria-hidden="true">/</span>
          <span>Quotes</span>
        </nav>
        <div class="feat-split">
          <div class="feat-copy">
            <p class="eyebrow">01 / Quotes</p>
            <h1 id="feat-quotes-heading" class="display-h1 feat-title">Price the job on site and text one link.</h1>
            <p class="lead">Build clean line-item quotes on your phone in four minutes. Your customer approves with no account and no app download.</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/signup">Start a free quote</a>
              <a class="link-underlined" href="/how-it-works">See all five steps</a>
            </div>
            <p class="hero-friction">Free for 5 quotes a month. No card.</p>
          </div>
          <div class="feat-media">
            <figure class="feat-shot-frame">${estimatePic}</figure>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="quotes-mech-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Built for truck cabs</p>
          <h2 id="quotes-mech-heading" class="display-h2">Fast inputs. Clean customer view.</h2>
        </div>
        <dl class="faq-dl">
          <div class="faq-item">
            <dt class="faq-q">Saved item prices in Settings</dt>
            <dd class="faq-a">Store your common services, units, and rates once. Pull them into new estimates without retyping descriptions.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Autosave while you type</dt>
            <dd class="faq-a">Every line saves automatically as you tap. Take a phone call mid-quote without losing your numbers.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Subtotal, tax, and valid-until date</dt>
            <dd class="faq-a">Totals update live with your tax rate. Set an expiration date so material quotes never go stale.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Sent from your own phone number</dt>
            <dd class="faq-a">Tap send to open your own texting app with the link filled in. Homeowners recognize your number immediately.</dd>
          </div>
        </dl>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="quotes-example-heading">
      <div class="container">
        <div class="feat-example-grid">
          <div>
            <p class="eyebrow">Example quote (sample data)</p>
            <h2 id="quotes-example-heading" class="display-h2">Northside Exterior Care &mdash; Estimate #1042</h2>
            <p class="feat-body">Every approved quote records a timestamped snapshot of the exact lines below. Customers can approve, request changes, decline, or print a PDF in two taps.</p>
            <table class="example-quote-table">
              <thead>
                <tr><th scope="col">Line item</th><th scope="col">Qty</th><th scope="col" class="num-col">Amount</th></tr>
              </thead>
              <tbody>
                <tr><td>Exterior siding soft-wash</td><td class="mono">2,200 sq ft</td><td class="mono num-col">$484.00</td></tr>
                <tr><td>Gutter flush and downspouts</td><td class="mono">1 job</td><td class="mono num-col">$165.00</td></tr>
                <tr><td>Tax (7.5%)</td><td class="mono">&mdash;</td><td class="mono num-col">$48.68</td></tr>
              </tbody>
              <tfoot>
                <tr><th scope="row" colspan="2">Total (example quote)</th><td class="mono num-col">$697.68</td></tr>
              </tfoot>
            </table>
          </div>
          <div class="feat-media">
            <figure class="feat-shot-frame">${approvalPic}</figure>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="quotes-limit-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">What it skips</p>
          <h2 id="quotes-limit-heading" class="display-h2 cancel-title">No multi-tier upsell funnels or forced customer portals.</h2>
          <p class="cancel-body">KovaQuote sends one clear price on one clean link. It does not send automated texts or emails for you, and it never forces your customer to create a password.</p>
        </div>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="quotes-more-heading">
      <div class="container">
        <div class="trades-head"><p class="eyebrow">More features</p><h2 id="quotes-more-heading" class="display-h2">Keep moving through the job.</h2></div>
        <ul class="trade-list">${renderOtherFeaturesNav("quotes")}</ul>
      </div>
    </section>

    <section class="band band-raised close-band" aria-labelledby="quotes-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="quotes-close-heading" class="display-h2 close-title">Send your next quote before you leave the driveway.</h2>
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
    title: "Phone quoting for service crews — KovaQuote",
    description: "Build line-item quotes on your phone in 4 minutes with saved prices, autosave, and no-account customer approval links. Free for 5 quotes a month.",
    canonicalPath: "/features/quotes",
    currentPath: "/features/quotes",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Features", path: "/features" },
        { name: "Quotes", path: "/features/quotes" },
      ], base),
    ],
    preloadHeroImage: true,
  });
}

function renderInvoicingFeature(base) {
  const invoicePic = screenPicture({
    name: "invoice",
    alt: "KovaQuote Invoice 1042 showing line items, $697.68 amount due, and direct Venmo instructions",
    eager: true,
    className: "feat-shot-img",
  });

  const bodyHtml = `
    <section class="feat-hero band-paper" aria-labelledby="feat-inv-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/features">Features</a><span aria-hidden="true">/</span>
          <span>Invoicing</span>
        </nav>
        <div class="feat-split">
          <div class="feat-copy">
            <p class="eyebrow">02 / Invoicing</p>
            <h1 id="feat-inv-heading" class="display-h1 feat-title">One tap turns a signed quote into an invoice.</h1>
            <p class="lead">Every approved line item, tax rate, and customer detail copies over cleanly. Send the invoice link the minute the job finishes.</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/signup">Start a free quote</a>
              <a class="link-underlined" href="/features/payments">See 0% direct payments</a>
            </div>
            <p class="hero-friction">Free for 5 quotes a month. No card.</p>
          </div>
          <div class="feat-media">
            <figure class="feat-shot-frame">${invoicePic}</figure>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="inv-details-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Zero double entry</p>
          <h2 id="inv-details-heading" class="display-h2">Finish the job, tap once, and bill on the spot.</h2>
        </div>
        <dl class="faq-dl">
          <div class="faq-item">
            <dt class="faq-q">Copies every approved line</dt>
            <dd class="faq-a">Quantities, unit prices, tax, and customer details move from estimate to invoice in one tap.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Your direct payment methods attached</dt>
            <dd class="faq-a">Any payment option or custom payment link you add in Settings — Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR codes, custom URLs, check, cash, or bank transfer — appears automatically with a 0% invoice cut.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Unpaid vs paid status at a glance</dt>
            <dd class="faq-a">Invoices stay open until you tap Mark paid. Your unpaid queue sorts oldest first so nothing gets buried.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Printable PDF and full CSV export</dt>
            <dd class="faq-a">Customers can print or save a clean PDF anytime. Export all estimates and invoices to CSV for your bookkeeper.</dd>
          </div>
        </dl>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="inv-limit-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">Honest boundary</p>
          <h2 id="inv-limit-heading" class="display-h2 cancel-title">Built for fast billing, not full accounting or dispatch.</h2>
          <p class="cancel-body">KovaQuote does not replace your calendar, payroll, or accounting ledger. Export your invoices to CSV whenever your accountant needs them, and keep your job-site billing light.</p>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="inv-more-heading">
      <div class="container">
        <div class="trades-head"><p class="eyebrow">More features</p><h2 id="inv-more-heading" class="display-h2">The rest of the workflow.</h2></div>
        <ul class="trade-list">${renderOtherFeaturesNav("invoicing")}</ul>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="inv-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="inv-close-heading" class="display-h2 close-title">Stop rewriting invoices at the kitchen table.</h2>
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
    title: "1-tap invoicing from signed quotes — KovaQuote",
    description: "Convert approved estimates into invoices in 1 tap with your direct payment methods, unpaid tracking, printable PDFs, and full CSV export.",
    canonicalPath: "/features/invoicing",
    currentPath: "/features/invoicing",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Features", path: "/features" },
        { name: "Invoicing", path: "/features/invoicing" },
      ], base),
    ],
  });
}

function renderPaymentsFeature(base) {
  const invoicePic = screenPicture({
    name: "invoice",
    alt: "KovaQuote invoice displaying Venmo handle @northsidecare with Copy button and direct payment instructions",
    eager: true,
    className: "feat-shot-img",
  });

  const bodyHtml = `
    <section class="feat-hero band-paper" aria-labelledby="feat-pay-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/features">Features</a><span aria-hidden="true">/</span>
          <span>Direct payments</span>
        </nav>
        <div class="feat-split">
          <div class="feat-copy">
            <p class="eyebrow">03 / Direct payments</p>
            <h1 id="feat-pay-heading" class="display-h1 feat-title">Keep 100% of every invoice you send.</h1>
            <p class="lead">Put any payment option or custom payment link right on the invoice — Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR code, custom URL, check, cash, or bank transfer. KovaQuote takes 0% and never holds your funds.</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/signup">Start a free quote</a>
              <a class="link-underlined" href="/pricing">See plan pricing</a>
            </div>
            <p class="hero-friction">Free for 5 quotes a month. No card.</p>
          </div>
          <div class="feat-media">
            <figure class="feat-shot-frame">${invoicePic}</figure>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-ink money-band" aria-labelledby="pay-math-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Plain math</p>
          <h2 id="pay-math-heading" class="display-h2 money-title">What 2.9% + 30&cent; actually costs a small crew.</h2>
          <p class="money-body">Standard card processing takes a slice off the top of every invoice. Direct bank, check, Zelle, or Venmo payments leave that margin in your account.</p>
        </div>
        <div class="math-table-wrap">
          <table class="math-table">
            <thead>
              <tr>
                <th scope="col">Monthly billed volume</th>
                <th scope="col">2.9% + 30&cent; card fee (20 jobs)</th>
                <th scope="col">KovaQuote direct pay cut</th>
                <th scope="col">Kept per year</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="mono">$5,000 / mo</td>
                <td class="mono">$151 / mo</td>
                <td class="mono">$0</td>
                <td class="mono">$1,812 / yr</td>
              </tr>
              <tr>
                <td class="mono">$10,000 / mo</td>
                <td class="mono">$296 / mo</td>
                <td class="mono">$0</td>
                <td class="mono">$3,552 / yr</td>
              </tr>
              <tr>
                <td class="mono">$20,000 / mo</td>
                <td class="mono">$586 / mo</td>
                <td class="mono">$0</td>
                <td class="mono">$7,032 / yr</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="math-footnote mono">Note: Card processing fees apply only if you choose a separate card processor outside KovaQuote. KovaQuote takes 0% on all invoices.</p>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="pay-limit-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">How money moves</p>
          <h2 id="pay-limit-heading" class="display-h2 cancel-title">KovaQuote never touches customer cards or holds payouts.</h2>
          <p class="cancel-body">We do not collect customer credit cards or auto-reconcile bank feeds. Your customer pays you directly using the methods you enter in Settings, and you tap Mark paid when the money lands in your account.</p>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="pay-more-heading">
      <div class="container">
        <div class="trades-head"><p class="eyebrow">More features</p><h2 id="pay-more-heading" class="display-h2">The rest of the workflow.</h2></div>
        <ul class="trade-list">${renderOtherFeaturesNav("payments")}</ul>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="pay-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="pay-close-heading" class="display-h2 close-title">Stop handing 3% of your labor to a middleman.</h2>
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
    title: "0% direct payments on service invoices — KovaQuote",
    description: "Keep 100% of every invoice with any payment option or custom payment link (Venmo, Zelle, Cash App, PayPal, Square, Stripe, QR, check, cash, or bank transfer). KovaQuote takes 0% and never holds funds.",
    canonicalPath: "/features/payments",
    currentPath: "/features/payments",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Features", path: "/features" },
        { name: "Direct payments", path: "/features/payments" },
      ], base),
    ],
  });
}

function renderFollowUpFeature(base) {
  const sendPic = screenPicture({
    name: "estimate",
    alt: "KovaQuote estimate screen with Mark as sent action ready for phone follow-up",
    eager: true,
    className: "feat-shot-img",
  });

  const bodyHtml = `
    <section class="feat-hero band-paper" aria-labelledby="feat-fu-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/features">Features</a><span aria-hidden="true">/</span>
          <span>Follow-up</span>
        </nav>
        <div class="feat-split">
          <div class="feat-copy">
            <p class="eyebrow">04 / Follow-up</p>
            <h1 id="feat-fu-heading" class="display-h1 feat-title">See what is unpaid oldest first. Nudge in one tap.</h1>
            <p class="lead">Open quotes and unpaid invoices stay sorted oldest first so money never slips through the cracks. One tap opens your texting app from your real number.</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/signup">Start a free quote</a>
              <a class="link-underlined" href="/how-it-works">See how it works</a>
            </div>
            <p class="hero-friction">Free for 5 quotes a month. No card.</p>
          </div>
          <div class="feat-media">
            <figure class="feat-shot-frame">${sendPic}</figure>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="fu-how-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">No buried receivables</p>
          <h2 id="fu-how-heading" class="display-h2">Two minutes on Friday clears your unpaid list.</h2>
        </div>
        <dl class="faq-dl">
          <div class="faq-item">
            <dt class="faq-q">Oldest-first unpaid queue</dt>
            <dd class="faq-a">The Unpaid tab lists every open invoice from oldest to newest so you chase the oldest checks first.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">One-tap SMS reminder</dt>
            <dd class="faq-a">Tap Remind by text to open your own messaging app with a polite reminder and the direct invoice link filled in.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Follow up on sent quotes</dt>
            <dd class="faq-a">See which quotes are still waiting on approval and text the homeowner a quick check-in from your number.</dd>
          </div>
          <div class="faq-item">
            <dt class="faq-q">Clear status history</dt>
            <dd class="faq-a">Every estimate shows draft, sent, approved, changes requested, or declined without digging through texts.</dd>
          </div>
        </dl>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="fu-limit-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">Real number, real control</p>
          <h2 id="fu-limit-heading" class="display-h2 cancel-title">Zero automated spam texts behind your back.</h2>
          <p class="cancel-body">KovaQuote never fires off automated drip texts or nagging emails to your customers. You choose when to tap send, and every message goes out from your own phone number.</p>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="fu-more-heading">
      <div class="container">
        <div class="trades-head"><p class="eyebrow">More features</p><h2 id="fu-more-heading" class="display-h2">The rest of the workflow.</h2></div>
        <ul class="trade-list">${renderOtherFeaturesNav("follow-up")}</ul>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="fu-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="fu-close-heading" class="display-h2 close-title">Collect what you already earned.</h2>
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
    title: "Oldest-first invoice follow-up by text — KovaQuote",
    description: "Track open quotes and unpaid invoices oldest first. Send 1-tap SMS reminders from your own number with zero automated spam drips.",
    canonicalPath: "/features/follow-up",
    currentPath: "/features/follow-up",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Features", path: "/features" },
        { name: "Follow-up", path: "/features/follow-up" },
      ], base),
    ],
  });
}

export function renderFeaturePage(slug) {
  const base = canonicalBaseUrl();
  if (slug === "quotes") return renderQuotesFeature(base);
  if (slug === "invoicing") return renderInvoicingFeature(base);
  if (slug === "payments") return renderPaymentsFeature(base);
  if (slug === "follow-up") return renderFollowUpFeature(base);
  return null;
}
