import { marketingShell } from "../marketingShell.js";
import { screenPicture, orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";

const TRADES = [
  {
    num: "01",
    slug: "plumbing",
    name: "Plumbing",
    hubLine: "Water heaters, drain clearing, valve swaps, and emergency repairs priced before you cut pipe.",
    metaTitle: "Quoting software for plumbers — KovaQuote",
    metaDesc: "Build plumbing quotes on your phone in 4 minutes for water heaters, repipes, and drain calls. Zero card fees on direct pay. Free for 5 quotes a month.",
    eyebrow: "01 / Plumbing",
    h1: "Quote the water heater before you touch the shutoff.",
    lead: "Price parts, haul-away, and labor from the basement or driveway. Text one link so the homeowner signs before you pull a wrench.",
    screen: "estimate",
    screenAlt: "KovaQuote phone estimate builder ready for residential plumbing line items",
    jobsEyebrow: "Common service tickets",
    jobsHeading: "Built for residential and emergency plumbing calls.",
    jobs: [
      ["01", "Water heater swaps", "50-gallon gas or electric tanks with pan, expansion tank, flex lines, and haul-away."],
      ["02", "Main line hydro-jetting", "Cleanout access, camera inspection, and root clearing priced clearly up front."],
      ["03", "Slab leak reroutes", "PEX bypass runs, isolation valves, and wall-patch notes documented in writing."],
      ["04", "Fixture rough-ins", "Toilets, garbage disposals, hose bibs, and kitchen faucets from saved parts rates."],
      ["05", "PRV and shutoff valves", "Main pressure-reducing valves and quarter-turn ball valves quoted on the spot."],
    ],
    exampleLabel: "Example plumbing quote (sample data)",
    exampleHeading: "50-gallon gas water heater replacement",
    exampleIntro: "Homeowners hesitate on $2,000+ tickets when the number only lives in a text message. A clean line-item breakdown gets signed in two taps.",
    exampleRows: [
      ["50-gal atmospheric gas water heater + install", "1 unit", "$1,850.00"],
      ["Drain pan, thermal expansion tank, brass shutoff", "1 kit", "$265.00"],
      ["Old tank drain, removal, and disposal haul-away", "1 job", "$145.00"],
      ["Tax (7.5%)", "—", "$169.50"],
    ],
    exampleTotal: "$2,429.50",
    exampleCaption: "Sample residential plumbing bid. Customer approves with no login and locks a timestamped scope.",
    realityEyebrow: "Field reality",
    realityHeading: "Why small plumbing shops switch off paper and card gateways.",
    realities: [
      ["Built for wet hands and crawlspaces", "Big tap targets and saved part prices let you finish a bid in under four minutes without squinting at a tiny spreadsheet."],
      ["Firm price before cutting pipe", "On an emergency leak call, the homeowner gets a written link from your real phone number and approves before work begins."],
      ["Keep $70 on a $2,400 ticket", "Standard 2.9% card processing drains $70 off a single water heater swap. Direct check, Zelle, or Venmo keeps 100% in your account."],
    ],
    limitTitle: "No dispatch boards or inventory warehouse bloat.",
    limitBody: "KovaQuote does not manage truck GPS, parts warehouse stock, or recurring membership billing. It handles quotes, written approvals, zero-fee invoices, and oldest-first follow-up fast.",
    closeTitle: "Send your next plumbing bid before leaving the basement.",
  },
  {
    num: "02",
    slug: "electrical",
    name: "Electrical",
    hubLine: "200A panels, Level 2 EV chargers, circuits, and troubleshooting signed before pulling permits.",
    metaTitle: "Quoting software for electricians — KovaQuote",
    metaDesc: "Write electrical quotes on site for panel upgrades, EV chargers, and circuits. Lock written scope with valid-until dates and 0% payment fees.",
    eyebrow: "02 / Electrical",
    h1: "Lock the panel scope in writing before you pull a permit.",
    lead: "Copper and breaker prices move fast. Send an itemized electrical quote with a clear valid-until date straight from the garage.",
    screen: "approval",
    screenAlt: "Customer approval screen showing clear scope and Approve estimate action for an electrical job",
    jobsEyebrow: "Common electrical work",
    jobsHeading: "Clean line items for service electricians and small crews.",
    jobs: [
      ["01", "200A panel upgrades", "Main service panel, grounding rods, breakers, and utility coordination clearly listed."],
      ["02", "Level 2 EV charger installs", "50A dedicated breaker, 6/3 Romex or conduit run, NEMA 14-50 or hardwired wall box."],
      ["03", "Recessed lighting circuits", "Per-can pricing, dimmer switches, and attic fishing separated from drywall patching."],
      ["04", "Dedicated subpanels", "Garage, workshop, or hot-tub subpanels with feeder wire length priced transparently."],
      ["05", "Troubleshooting and GFCI/AFCI", "Diagnostic hour plus code-required breaker or outlet replacements approved on site."],
    ],
    exampleLabel: "Example electrical quote (sample data)",
    exampleHeading: "Level 2 EV charger circuit installation",
    exampleIntro: "Clear wire-run assumptions prevent disputes when a garage panel sits across the house from the driveway.",
    exampleRows: [
      ["50A two-pole breaker and hardwired wall charger mount", "1 circuit", "$640.00"],
      ["6/3 copper NM-B run through unfinished basement (45 ft)", "45 ft", "$315.00"],
      ["Load calculation, permit filing, and final inspection", "1 permit", "$225.00"],
      ["Tax on materials (7.5%)", "—", "$41.25"],
    ],
    exampleTotal: "$1,221.25",
    exampleCaption: "Sample electrical quote. Valid-until date protects your bid against copper and breaker price swings.",
    realityEyebrow: "Field reality",
    realityHeading: "Built for the way licensed electrical shops protect margin.",
    realities: [
      ["Expiration dates protect material bids", "Copper wire and AFCI breakers change cost every month. Every KovaQuote estimate displays an explicit valid-until date."],
      ["Written scope before opening drywall", "Homeowners approve the exact circuit count and drywall exclusions in two taps, locking a timestamped record before work starts."],
      ["Zero cut on big panel invoices", "A $4,200 service upgrade loses over $120 to card fees. List Zelle, check, or bank transfer on your invoice and keep every dollar."],
    ],
    limitTitle: "No CAD load diagrams or permit portal filings.",
    limitBody: "KovaQuote stays focused on fast estimating, written customer sign-off, one-tap invoicing, and unpaid tracking. Keep your inspection and load-calc tools separate.",
    closeTitle: "Get your next EV charger or panel bid signed on site.",
  },
  {
    num: "03",
    slug: "hvac",
    name: "HVAC",
    hubLine: "Condenser changeouts, mini-splits, blower repairs, and duct sealing quoted from the truck.",
    metaTitle: "Quoting software for HVAC crews — KovaQuote",
    metaDesc: "Send HVAC quotes from the truck for condenser swaps, mini-splits, and repairs. Easy spouse link approval and 0% payment cut on big tickets.",
    eyebrow: "03 / HVAC",
    h1: "Stop losing $200 in card fees on every changeout.",
    lead: "Build clean equipment and labor bids in four minutes. Send one link the homeowner can forward to their spouse and sign before you order the unit.",
    screen: "invoice",
    screenAlt: "KovaQuote zero-fee invoice showing direct bank transfer and Venmo payment instructions",
    jobsEyebrow: "Common HVAC tickets",
    jobsHeading: "From summer capacitor calls to full condenser installs.",
    jobs: [
      ["01", "Condenser and coil changeouts", "3-ton outdoor unit, matched evaporator coil, line-set flush, and refrigerant charge."],
      ["02", "Ductless mini-split installs", "Single or multi-zone wall heads, line-hide cover, pad, and dedicated whip hookup."],
      ["03", "Blower motors and capacitors", "Diagnostic callout plus OEM motor or dual-run capacitor swapped the same afternoon."],
      ["04", "Ductwork sealing and returns", "Mastic sealing, flex-run replacements, and added return grilles priced by the run."],
      ["05", "Seasonal tune-up add-ons", "Coil wash, condensate float switch, and UV or media filter upgrades approved cleanly."],
    ],
    exampleLabel: "Example HVAC quote (sample data)",
    exampleHeading: "3-ton condenser and evaporator coil replacement",
    exampleIntro: "High-ticket HVAC jobs stall when both decision-makers cannot read the scope clearly. One shareable link solves that in seconds.",
    exampleRows: [
      ["3-ton 15 SEER2 condenser and matched cased coil", "1 system", "$4,650.00"],
      ["Line-set flush, filter drier, new pad, whip, and startup", "1 install", "$1,480.00"],
      ["EPA recovery and disposal of existing equipment", "1 unit", "$240.00"],
      ["Tax (7.5%)", "—", "$477.75"],
    ],
    exampleTotal: "$6,847.75",
    exampleCaption: "Sample HVAC replacement quote. One tap turns the signed bid into a zero-fee invoice after commissioning.",
    realityEyebrow: "Field reality",
    realityHeading: "Why small HVAC operators keep quoting simple.",
    realities: [
      ["Big tickets bleed fast at 2.9%", "On a $6,800 changeout, standard card processing takes $197. Direct check, Zelle, or ACH instructions keep that cash in your shop."],
      ["Built for the spouse forward", "Half of residential installs need a second pair of eyes. One no-login link forwards cleanly by text so both owners review and sign."],
      ["Signed approval before ordering equipment", "Never order a matched coil from the supply house on a verbal maybe. Wait for the timestamped approval snapshot first."],
    ],
    limitTitle: "No Manual J load software or financing portals.",
    limitBody: "KovaQuote does not bundle consumer lending, service-agreement autopay, or GPS dispatch. It gives small HVAC crews fast bids, written approvals, and 0%-fee invoices.",
    closeTitle: "Quote the next install before pulling out of the driveway.",
  },
  {
    num: "04",
    slug: "landscaping",
    name: "Landscaping",
    hubLine: "Yard cleanups, mulch by the yard, sod, drainage, and hardscapes priced during the walk.",
    metaTitle: "Quoting software for landscapers — KovaQuote",
    metaDesc: "Quote cleanups, mulch, sod, and drainage while walking the property. Handle add-ons with clean change requests and 0% payment fees.",
    eyebrow: "04 / Landscaping",
    h1: "Walk the yard once. Send the bid before the next stop.",
    lead: "Price mulch by the yard, edging by the bed, and haul-away on your phone between properties. No more evening backlog after six walkthroughs.",
    screen: "estimate",
    screenAlt: "KovaQuote estimate builder on a phone with unit quantities and line-item pricing",
    jobsEyebrow: "Common outdoor work",
    jobsHeading: "Made for lawn, cleanup, drainage, and hardscape crews.",
    jobs: [
      ["01", "Spring and fall cleanups", "Leaf clearing, perennial cutbacks, bed weeding, and dump-fee haul-away."],
      ["02", "Mulch and bed edging", "Cubic yards of hardwood mulch plus crisp spade edging priced per yard or bed."],
      ["03", "Sod installation", "Old turf stripping, topsoil grading, pallet delivery, and fresh sod roll-out."],
      ["04", "French drains and grading", "Trenching by the linear foot, perforated pipe, washed gravel, and pop-up emitters."],
      ["05", "Paver walkways and patios", "Base excavation, compacted gravel, polymeric sand, and border stone itemized clearly."],
    ],
    exampleLabel: "Example landscaping quote (sample data)",
    exampleHeading: "Spring bed cleanup and hardwood mulch install",
    exampleIntro: "Break out yardage and dump fees clearly so homeowners see exactly why your bid costs more than a pickup with a rake.",
    exampleRows: [
      ["Shrub pruning, bed weeding, and deep spade edging", "6 hrs crew", "$540.00"],
      ["Double-shredded hardwood mulch supplied and spread", "8 cu yds", "$920.00"],
      ["Green-waste loading and municipal dump disposal", "1 load", "$135.00"],
      ["Tax (7.5%)", "—", "$119.63"],
    ],
    exampleTotal: "$1,714.63",
    exampleCaption: "Sample landscaping bid. Homeowners can request fence-line add-ons right on the quote page.",
    realityEyebrow: "Field reality",
    realityHeading: "Built for six-property days and muddy boots.",
    realities: [
      ["Quote between stops, not at 9 p.m.", "Saved per-yard mulch and hourly crew rates let you text the bid from the truck cab while the yard layout is still fresh."],
      ["Clean change requests for add-ons", "When a homeowner asks to add the back fence line, they submit a change request on the quote link instead of burying it in texts."],
      ["Oldest-first unpaid tracking", "After a busy rainy week, open the Unpaid list to see which completed cleanups still owe and nudge them from your real number."],
    ],
    limitTitle: "No route optimization or chemical-application logs.",
    limitBody: "KovaQuote does not route mowing crews or track fertilizer compliance sheets. It handles job-site bids, written sign-off, zero-fee invoicing, and fast SMS follow-up.",
    closeTitle: "Clear your quote backlog before leaving the yard.",
  },
  {
    num: "05",
    slug: "cleaning",
    name: "Cleaning",
    hubLine: "Move-out turnovers, deep cleans, post-construction, and exterior washing quoted room by room.",
    metaTitle: "Quoting software for cleaning crews — KovaQuote",
    metaDesc: "Quote move-outs, deep cleans, and recurring homes room by room on your phone. Stop scope creep with signed line items and 0%-fee Zelle/Venmo invoices.",
    eyebrow: "05 / Cleaning",
    h1: "Put every room and add-on in writing before move-out day.",
    lead: "Price bedrooms, baths, oven interiors, and baseboards clearly on your phone. Get signed approval up front and collect by Zelle or Venmo before leaving.",
    screen: "approval",
    screenAlt: "Customer quote approval screen showing itemized cleaning lines and Approve estimate button",
    jobsEyebrow: "Common cleaning jobs",
    jobsHeading: "Itemized quotes for residential, turnover, and exterior teams.",
    jobs: [
      ["01", "Move-in and move-out turnovers", "Empty-home deep cleans with inside cabinets, drawers, and landlord checklist items."],
      ["02", "First-time deep cleans", "Baseboards, ceiling fans, blinds, and heavy kitchen or bath buildup priced separately."],
      ["03", "Post-construction cleanup", "Drywall dust removal, sticker scraping, window tracks, and multi-pass vacuuming."],
      ["04", "Window and exterior washing", "Interior/exterior glass, screen rinses, soft-wash siding, and gutter flushes."],
      ["05", "Recurring biweekly homes", "Clear baseline visit price so clients know what is included every second Tuesday."],
    ],
    exampleLabel: "Example cleaning quote (sample data)",
    exampleHeading: "3-bed / 2-bath move-out deep clean",
    exampleIntro: "Listing oven, fridge, and baseboard add-ons as separate lines prevents awkward conversations when a property manager inspects the house.",
    exampleRows: [
      ["Empty-home deep clean (3 bed, 2 bath, kitchen, living)", "1 visit", "$340.00"],
      ["Inside oven and refrigerator degrease", "2 appliances", "$95.00"],
      ["Hand-wiped baseboards, sills, and interior door frames", "1 whole home", "$85.00"],
      ["Tax (7.5%)", "—", "$39.00"],
    ],
    exampleTotal: "$559.00",
    exampleCaption: "Sample move-out quote. One tap converts the signed checklist into a direct-pay invoice.",
    realityEyebrow: "Field reality",
    realityHeading: "How small cleaning businesses stop scope creep and late checks.",
    realities: [
      ["Timestamped line items end scope creep", "When inside-fridge cleaning is clearly priced or excluded on the approved link, nobody assumes it was free."],
      ["Paid before leaving the driveway", "Convert to an invoice in one tap as the final walkthrough finishes. Clients copy your Zelle or Venmo handle on the spot with 0% fee."],
      ["Zero app friction for property managers", "Landlords and busy homeowners open one link, tap approve, and save a PDF receipt for their deposit file without creating a login."],
    ],
    limitTitle: "No recurring calendar dispatch or crew timecards.",
    limitBody: "KovaQuote does not manage shift schedules, employee timeclocks, or automatic card-on-file charges. It keeps quoting, sign-off, and zero-fee invoicing clean and fast.",
    closeTitle: "Send your next move-out quote in four minutes.",
  },
];

export function renderIndustriesHubPage() {
  const base = canonicalBaseUrl();
  const rowsHtml = TRADES.map((t) => `<li class="trade-row">
    <a class="trade-link" href="/industries/${t.slug}">
      <span class="trade-num mono">${t.num}</span>
      <span class="trade-name">${t.name}</span>
      <span class="trade-detail">${t.hubLine}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");

  const bodyHtml = `
    <section class="hiw-intro band-paper" aria-labelledby="ind-hub-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span><span>Industries</span>
        </nav>
        <h1 id="ind-hub-heading" class="hiw-statement">Built for 1&ndash;10 person crews that price work on site.</h1>
        <p class="lead hiw-lead">Pick your trade to see sample line items, field objections, and how zero-fee direct invoicing fits your ticket size.</p>
      </div>
    </section>

    <section class="band band-raised" aria-label="Trade pages">
      <div class="container">
        <ul class="trade-list">${rowsHtml}</ul>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="ind-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="ind-close-heading" class="display-h2 close-title">Run another trade? The same four-minute quote flow fits.</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="btn btn-secondary" href="/contact">Book a demo</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Industries — Quoting software for service trades | KovaQuote",
    description: "Phone-first quoting and 0%-fee invoicing for plumbing, electrical, HVAC, landscaping, and cleaning crews. Free for 5 quotes a month.",
    canonicalPath: "/industries",
    currentPath: "/industries",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Industries", path: "/industries" },
      ], base),
    ],
  });
}

export function renderIndustryPage(slug) {
  const trade = TRADES.find((t) => t.slug === slug);
  if (!trade) return null;
  const base = canonicalBaseUrl();

  const pic = screenPicture({
    name: trade.screen,
    alt: trade.screenAlt,
    eager: true,
    className: "feat-shot-img",
  });

  const jobsHtml = trade.jobs.map(([num, title, desc]) => `<li class="trade-row trade-static-row">
    <span class="trade-num mono">${num}</span>
    <span class="trade-name">${escapeHtml(title)}</span>
    <span class="trade-detail">${escapeHtml(desc)}</span>
  </li>`).join("");

  const exampleRowsHtml = trade.exampleRows.map(([item, qty, amt]) => `<tr>
    <td>${escapeHtml(item)}</td>
    <td class="mono">${escapeHtml(qty)}</td>
    <td class="mono num-col">${escapeHtml(amt)}</td>
  </tr>`).join("");

  const realitiesHtml = trade.realities.map(([q, a]) => `<div class="faq-item">
    <dt class="faq-q">${escapeHtml(q)}</dt>
    <dd class="faq-a">${escapeHtml(a)}</dd>
  </div>`).join("");

  const otherTradesHtml = TRADES.filter((t) => t.slug !== slug).map((t) => `<li class="trade-row">
    <a class="trade-link" href="/industries/${t.slug}">
      <span class="trade-num mono">${t.num}</span>
      <span class="trade-name">${t.name}</span>
      <span class="trade-detail">${t.hubLine}</span>
      <span class="trade-arrow mono" aria-hidden="true">-&gt;</span>
    </a>
  </li>`).join("");

  const bodyHtml = `
    <section class="feat-hero band-paper" aria-labelledby="ind-heading">
      <div class="container">
        <nav class="breadcrumb mono" aria-label="Breadcrumb">
          <a href="/">Home</a><span aria-hidden="true">/</span>
          <a href="/industries">Industries</a><span aria-hidden="true">/</span>
          <span>${escapeHtml(trade.name)}</span>
        </nav>
        <div class="feat-split">
          <div class="feat-copy">
            <p class="eyebrow">${escapeHtml(trade.eyebrow)}</p>
            <h1 id="ind-heading" class="display-h1 feat-title">${escapeHtml(trade.h1)}</h1>
            <p class="lead">${escapeHtml(trade.lead)}</p>
            <div class="hero-actions">
              <a class="btn btn-primary" href="/signup">Start a free quote</a>
              <a class="link-underlined" href="/how-it-works">See how it works</a>
            </div>
            <p class="hero-friction">Free for 5 quotes a month. No card.</p>
          </div>
          <div class="feat-media">
            <figure class="feat-shot-frame">${pic}</figure>
          </div>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="ind-jobs-heading">
      <div class="container">
        <div class="trades-head">
          <p class="eyebrow">${escapeHtml(trade.jobsEyebrow)}</p>
          <h2 id="ind-jobs-heading" class="display-h2">${escapeHtml(trade.jobsHeading)}</h2>
        </div>
        <ul class="trade-list">${jobsHtml}</ul>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="ind-example-heading">
      <div class="container">
        <div class="prose-wide">
          <p class="eyebrow">${escapeHtml(trade.exampleLabel)}</p>
          <h2 id="ind-example-heading" class="display-h2 ind-ex-heading">${escapeHtml(trade.exampleHeading)}</h2>
          <p class="feat-body">${escapeHtml(trade.exampleIntro)}</p>
          <table class="example-quote-table">
            <thead>
              <tr><th scope="col">Line item</th><th scope="col">Qty</th><th scope="col" class="num-col">Amount</th></tr>
            </thead>
            <tbody>${exampleRowsHtml}</tbody>
            <tfoot>
              <tr><th scope="row" colspan="2">Example total</th><td class="mono num-col">${escapeHtml(trade.exampleTotal)}</td></tr>
            </tfoot>
          </table>
          <p class="ind-ex-caption mono">${escapeHtml(trade.exampleCaption)}</p>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="ind-reality-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">${escapeHtml(trade.realityEyebrow)}</p>
          <h2 id="ind-reality-heading" class="display-h2">${escapeHtml(trade.realityHeading)}</h2>
        </div>
        <dl class="faq-dl faq-dl-3">${realitiesHtml}</dl>
      </div>
    </section>

    <section class="band band-paper" aria-labelledby="ind-limit-heading">
      <div class="container">
        <div class="focus-block cancel-box">
          <p class="eyebrow">Honest scope</p>
          <h2 id="ind-limit-heading" class="display-h2 cancel-title">${escapeHtml(trade.limitTitle)}</h2>
          <p class="cancel-body">${escapeHtml(trade.limitBody)}</p>
        </div>
      </div>
    </section>

    <section class="band band-raised" aria-labelledby="ind-more-heading">
      <div class="container">
        <div class="trades-head"><p class="eyebrow">Other trades</p><h2 id="ind-more-heading" class="display-h2">See another service trade.</h2></div>
        <ul class="trade-list">${otherTradesHtml}</ul>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="ind-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="ind-close-heading" class="display-h2 close-title">${escapeHtml(trade.closeTitle)}</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start a free quote</a>
            <a class="btn btn-secondary" href="/contact">Book a demo</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: trade.metaTitle,
    description: trade.metaDesc,
    canonicalPath: `/industries/${trade.slug}`,
    currentPath: `/industries/${trade.slug}`,
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Industries", path: "/industries" },
        { name: trade.name, path: `/industries/${trade.slug}` },
      ], base),
    ],
  });
}
