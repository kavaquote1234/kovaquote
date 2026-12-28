import { marketingShell } from "../marketingShell.js";
import { screenPicture, orgJsonLdObject, breadcrumbJsonLd } from "./helpers.js";
import { renderRelatedSeoBand } from "./seoContent.js";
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
    lead: "Price bedrooms, baths, oven interiors, and baseboards clearly on your phone. Get signed approval up front and collect via any payment link or method with a 0% invoice cut.",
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
      ["Paid before leaving the driveway", "Convert to an invoice in one tap as the final walkthrough finishes. Clients pay via any payment link or method you list with a 0% invoice cut."],
      ["Zero app friction for property managers", "Landlords and busy homeowners open one link, tap approve, and save a PDF receipt for their deposit file without creating a login."],
    ],
    limitTitle: "No recurring calendar dispatch or crew timecards.",
    limitBody: "KovaQuote does not manage shift schedules, employee timeclocks, or automatic card-on-file charges. It keeps quoting, sign-off, and zero-fee invoicing clean and fast.",
    closeTitle: "Send your next move-out quote in four minutes.",
  },
  {
    "num": "06",
    "slug": "roofing",
    "name": "Roofing",
    "hubLine": "Shingle tear-offs, leak repairs, flashing swaps, and ridge vents quoted from the ladder.",
    "metaTitle": "Quoting software for roofers — KovaQuote",
    "metaDesc": "Build roofing quotes on your phone for tear-offs, leak repairs, and flashing work. Lock written scope and keep 100% of every check.",
    "eyebrow": "06 / Roofing",
    "h1": "Send the roof bid before you fold the ladder.",
    "lead": "Price squares, underlayment, flashing, and decking allowances on your phone. Get signed approval before ordering bundles from the supply yard.",
    "screen": "estimate",
    "screenAlt": "KovaQuote phone estimate builder for residential roofing line items",
    "jobsEyebrow": "Common roofing tickets",
    "jobsHeading": "Built for residential roofers and repair crews.",
    "jobs": [
      [
        "01",
        "Architectural shingle tear-offs",
        "Squares of tear-off, synthetic underlayment, starter strip, and haul-away priced cleanly."
      ],
      [
        "02",
        "Active leak and boot repairs",
        "Pipe boots, valley metal, and step flashing fixed the same day with clear pricing."
      ],
      [
        "03",
        "Decking sheet allowances",
        "Per-sheet OSB or plywood replacement rate documented up front before stripping."
      ],
      [
        "04",
        "Ridge vent and skylight flashing",
        "Cut-in ridge ventilation, aluminum drip edge, and ice-and-water shield lines."
      ],
      [
        "05",
        "Flat roof and EPDM patches",
        "Low-slope porch or garage torch-down and membrane seams quoted per square."
      ]
    ],
    "exampleLabel": "Example roofing quote (sample data)",
    "exampleHeading": "Pipe boot, chimney flashing, and valley leak repair",
    "exampleIntro": "Homeowners want a clear written scope on leak repairs so they know exactly which slope is covered.",
    "exampleRows": [
      [
        "Replace three cracked neoprene pipe boots with lead collars",
        "3 boots",
        "$435.00"
      ],
      [
        "Remove and re-flash brick chimney counter-flashing",
        "1 chimney",
        "$680.00"
      ],
      [
        "Ice-and-water shield and architectural shingle weave-in",
        "2 bundles",
        "$310.00"
      ],
      [
        "Tax on materials (7.5%)",
        "—",
        "$48.75"
      ]
    ],
    "exampleTotal": "$1,473.75",
    "exampleCaption": "Sample roofing repair bid. Customer signs from one link with zero account required.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Why small roofing crews ditch complex CRM suites.",
    "realities": [
      [
        "Per-sheet decking rate in writing",
        "Listing your per-sheet rotten-decking price up front prevents surprises once the old shingles come off."
      ],
      [
        "Keep $350 on a $12,000 roof",
        "Card gateways take 2.9% off big roof checks. Direct check or bank transfer instructions keep 100% in your account."
      ],
      [
        "Simple enough from the truck cab",
        "No 20-tab measurement software required just to send a clean repair or reroof price."
      ]
    ],
    "limitTitle": "No satellite eagle-view measurements or insurance Xactimate imports.",
    "limitBody": "KovaQuote focuses on fast phone quotes, written homeowner sign-off, 0%-fee invoicing, and oldest-first unpaid tracking.",
    "closeTitle": "Send your next roof quote before leaving the curb."
  },
  {
    "num": "07",
    "slug": "painting",
    "name": "Painting",
    "hubLine": "Interior rooms, cabinets, trim, and full exterior repaints quoted with clear coat counts.",
    "metaTitle": "Quoting software for painters — KovaQuote",
    "metaDesc": "Quote interior rooms, trim, cabinets, and exterior repaints on your phone. Document coat counts, prep, and paint lines with 0% payment fees.",
    "eyebrow": "07 / Painting",
    "h1": "Put prep, trim, and two-coat coverage in writing on site.",
    "lead": "Walk the rooms once, tap in walls, ceilings, and trim lines, and text one clean link before the homeowner calls three more painters.",
    "screen": "approval",
    "screenAlt": "Customer approval screen showing clear room-by-room painting line items",
    "jobsEyebrow": "Common painting jobs",
    "jobsHeading": "Built for interior, cabinet, and exterior painting crews.",
    "jobs": [
      [
        "01",
        "Interior room repaints",
        "Walls, ceilings, baseboards, and door casings priced room by room with coat counts."
      ],
      [
        "02",
        "Full exterior repaints",
        "Pressure wash, scraping, caulking, primer, and two finish coats on siding and trim."
      ],
      [
        "03",
        "Kitchen cabinet refinishing",
        "Door count, degreasing, sanding, bonding primer, and sprayed urethane finish."
      ],
      [
        "04",
        "Drywall patch and texture blend",
        "Nail pops, tape seams, and stain-blocking primer separated from finish paint."
      ],
      [
        "05",
        "Deck and fence staining",
        "Wash, brighten, and semi-transparent stain priced by square foot or linear run."
      ]
    ],
    "exampleLabel": "Example painting quote (sample data)",
    "exampleHeading": "Main-floor interior repaint (living, hall, kitchen)",
    "exampleIntro": "Separating ceiling and baseboard lines stops homeowners from assuming trim and closets were included for free.",
    "exampleRows": [
      [
        "Wall prep, caulk, and two coats matte interior paint",
        "1,450 sq ft",
        "$1,680.00"
      ],
      [
        "Baseboards, window sills, and four interior door frames",
        "1 floor",
        "$520.00"
      ],
      [
        "Premium paint, primer, tape, and drop-cloth materials",
        "7 gal",
        "$415.00"
      ],
      [
        "Tax on materials (7.5%)",
        "—",
        "$31.13"
      ]
    ],
    "exampleTotal": "$2,646.13",
    "exampleCaption": "Sample interior painting bid. Customer approves in two taps with a timestamped record.",
    "realityEyebrow": "Field reality",
    "realityHeading": "How small painting crews win faster and stop add-on arguments.",
    "realities": [
      [
        "Clear exclusions on closets and ceilings",
        "Documenting which rooms and coats are included ends mid-week scope creep before the first roller hits the wall."
      ],
      [
        "First clean bid wins the house",
        "Sending a neat line-item link ten minutes after the walkthrough beats painters who mail a PDF three days later."
      ],
      [
        "Zero cut on final balance checks",
        "Convert the signed bid to an invoice in one tap and collect by check, Zelle, or Venmo with 0% fee."
      ]
    ],
    "limitTitle": "No color-visualizer apps or crew timeclock software.",
    "limitBody": "KovaQuote keeps quoting, written customer sign-off, and zero-fee invoicing simple and fast on any phone.",
    "closeTitle": "Text your next painting bid before leaving the neighborhood."
  },
  {
    "num": "08",
    "slug": "pressure-washing",
    "name": "Pressure Washing",
    "hubLine": "Soft-wash siding, concrete driveways, roofs, and commercial flatwork priced by square foot.",
    "metaTitle": "Quoting software for pressure washers — KovaQuote",
    "metaDesc": "Quote house washes, concrete driveways, and roof soft-washes on your phone in 4 minutes. Get signed fast and keep 100% of every job.",
    "eyebrow": "08 / Pressure Washing",
    "h1": "Quote the driveway and house wash in four minutes flat.",
    "lead": "Save your per-square-foot soft-wash and surface-cleaner rates once. Text a crisp bid while standing on the sidewalk.",
    "screen": "estimate",
    "screenAlt": "KovaQuote estimate showing exterior siding soft-wash and gutter flush line items",
    "jobsEyebrow": "Common wash tickets",
    "jobsHeading": "Made for soft-wash, concrete, and exterior cleaning rigs.",
    "jobs": [
      [
        "01",
        "House soft-wash",
        "Vinyl, stucco, or Hardie siding treated for algae and rinsed clean at low pressure."
      ],
      [
        "02",
        "Driveway and walkway flatwork",
        "Surface cleaner pass plus post-treatment priced by square foot."
      ],
      [
        "03",
        "Roof moss and black-streak wash",
        "Low-pressure shingle treatment with plant rinse and gutter dilution."
      ],
      [
        "04",
        "Deck and fence wash",
        "Wood brightening and mildew removal prior to sealing or staining."
      ],
      [
        "05",
        "Storefront and dumpster pads",
        "Hot-water gum and grease removal quoted per visit for local shops."
      ]
    ],
    "exampleLabel": "Example pressure washing quote (sample data)",
    "exampleHeading": "Full house soft-wash and concrete driveway clean",
    "exampleIntro": "Bundling the driveway alongside the siding wash is easy when every line item sits cleanly on one phone link.",
    "exampleRows": [
      [
        "Two-story siding soft-wash and plant pre-rinse",
        "2,400 sq ft",
        "$528.00"
      ],
      [
        "Concrete driveway and front walk surface clean",
        "950 sq ft",
        "$285.00"
      ],
      [
        "Rust stain spot treatment near garage apron",
        "1 area",
        "$65.00"
      ],
      [
        "Tax (7.5%)",
        "—",
        "$65.85"
      ]
    ],
    "exampleTotal": "$943.85",
    "exampleCaption": "Sample exterior wash quote. One tap turns the approved job into a direct-pay invoice.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Built for solo rigs and two-truck wash crews.",
    "realities": [
      [
        "Quote while the rig is idling",
        "Saved square-foot rates let you price a house and driveway in two minutes without opening a laptop."
      ],
      [
        "Instant upsell clarity",
        "Homeowners can request a patio or fence add-on directly on the quote page with zero messy text threads."
      ],
      [
        "Paid via any link or method before rolling hose",
        "Send the invoice link at final walkaround and keep 100% with 0% processing cut."
      ]
    ],
    "limitTitle": "No chemical-mix calculators or route-mapping bloat.",
    "limitBody": "KovaQuote handles fast quotes, written sign-off, 0%-fee direct invoices, and oldest-first unpaid reminders.",
    "closeTitle": "Send your next wash quote before uncoiling the hose."
  },
  {
    "num": "09",
    "slug": "handyman",
    "name": "Handyman",
    "hubLine": "Punch lists, door hangs, drywall patches, TV mounts, and small repairs priced cleanly.",
    "metaTitle": "Quoting software for handymen — KovaQuote",
    "metaDesc": "Quote punch lists, drywall patches, door hangs, and home repairs on your phone in minutes. No account for homeowners and 0% payment fees.",
    "eyebrow": "09 / Handyman",
    "h1": "Turn a ten-item punch list into a signed quote in minutes.",
    "lead": "Stop guessing round numbers by text. List every small repair, hardware allowance, and minimum visit fee on one clean phone link.",
    "screen": "estimate",
    "screenAlt": "KovaQuote mobile estimate editor with itemized repair lines",
    "jobsEyebrow": "Common handyman tickets",
    "jobsHeading": "Built for solo handymen and small repair businesses.",
    "jobs": [
      [
        "01",
        "Homeowner punch lists",
        "Five to ten small fixes itemized line by line so every task is accounted for."
      ],
      [
        "02",
        "Interior and exterior door hangs",
        "Pre-hung slabs, deadbolts, weatherstripping, and threshold adjustments."
      ],
      [
        "03",
        "Drywall patches and trim",
        "Hole repair, tape and mud, baseboard swaps, and caulk touch-ups."
      ],
      [
        "04",
        "Fixtures and hardware swaps",
        "Ceiling fans, vanity faucets, grab bars, blinds, and heavy mirror mounts."
      ],
      [
        "05",
        "Rental turnover repairs",
        "Fast itemized bids for landlords and property managers between tenants."
      ]
    ],
    "exampleLabel": "Example handyman quote (sample data)",
    "exampleHeading": "Half-day home repair punch list",
    "exampleIntro": "Putting each small repair on its own line stops clients from adding three extra tasks at the end of the afternoon.",
    "exampleRows": [
      [
        "Hang pre-hung pantry door and install lever set",
        "1 door",
        "$240.00"
      ],
      [
        "Patch and sand two plumbing access drywall cuts",
        "2 patches",
        "$195.00"
      ],
      [
        "Install two bathroom grab bars into wall studs",
        "2 bars",
        "$140.00"
      ],
      [
        "Hardware and drywall compound allowance + tax",
        "1 lot",
        "$68.50"
      ]
    ],
    "exampleTotal": "$643.50",
    "exampleCaption": "Sample handyman punch list. Homeowner signs from their phone with no login.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Why independent handymen keep software simple.",
    "realities": [
      [
        "End the 'while you are here' creep",
        "When every task is listed and signed up front, extra requests become a clear added line instead of unpaid favors."
      ],
      [
        "No bloated monthly fee",
        "Free for up to 5 quotes a month forever, or flat $19/month Unlimited when your calendar fills up."
      ],
      [
        "Direct pay with 0% cut",
        "Take Venmo, Zelle, Cash App, or check right in the kitchen and keep every dollar you earned."
      ]
    ],
    "limitTitle": "No giant enterprise CRM or multi-truck dispatch menus.",
    "limitBody": "KovaQuote stays light and easy to use on your phone: quotes, approvals, invoices, and oldest-first follow-up.",
    "closeTitle": "Price your next punch list before leaving the house."
  },
  {
    "num": "10",
    "slug": "tree-service",
    "name": "Tree Service",
    "hubLine": "Tree removals, crown thinning, stump grinding, and storm cleanup quoted on site.",
    "metaTitle": "Quoting software for tree services — KovaQuote",
    "metaDesc": "Quote tree removals, pruning, stump grinding, and brush haul-away on your phone. Lock written scope and keep 100% of every check.",
    "eyebrow": "10 / Tree Service",
    "h1": "Put removal, stump depth, and haul-away in writing.",
    "lead": "Walk the yard, note drop-zone hazards, and text an itemized tree quote from your pickup before the next estimate.",
    "screen": "approval",
    "screenAlt": "Customer estimate approval view for a residential tree removal quote",
    "jobsEyebrow": "Common tree work",
    "jobsHeading": "Built for climbing, bucket-truck, and stump crews.",
    "jobs": [
      [
        "01",
        "Hazardous tree removals",
        "Sectional rigging over roofs or fences with clear limb and trunk disposal lines."
      ],
      [
        "02",
        "Crown thinning and deadwooding",
        "Canopy lift over driveways and rooflines priced per tree."
      ],
      [
        "03",
        "Stump grinding and chip cleanup",
        "Grind depth in inches plus whether wood chips stay or get hauled."
      ],
      [
        "04",
        "Storm damage and fallen limbs",
        "Emergency roof or driveway clearing quoted clearly before firing saws."
      ],
      [
        "05",
        "Lot clearing and brush chipping",
        "Half-day or full-day chipper crew rate itemized cleanly."
      ]
    ],
    "exampleLabel": "Example tree service quote (sample data)",
    "exampleHeading": "Dead oak removal and stump grinding",
    "exampleIntro": "Spelling out stump grind depth and wood-chip haul-away prevents misunderstandings after the crew packs up.",
    "exampleRows": [
      [
        "Rigged removal of 45 ft dead red oak near garage",
        "1 tree",
        "$2,150.00"
      ],
      [
        "Chip brush and haul all trunk logs off site",
        "1 load",
        "$450.00"
      ],
      [
        "Grind stump 8 inches below grade, rake chips neat",
        "1 stump",
        "$325.00"
      ],
      [
        "Tax (7.5%)",
        "—",
        "$219.38"
      ]
    ],
    "exampleTotal": "$3,144.38",
    "exampleCaption": "Sample tree removal bid. Timestamped approval locks scope before crew day.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Built for tree owners who quote six yards a day.",
    "realities": [
      [
        "No chip-haul misunderstandings",
        "Listing whether logs stay for firewood or leave in the dump truck avoids disputes at final walkaround."
      ],
      [
        "Save $90+ on every $3,000 removal",
        "List check, Zelle, or bank transfer on your invoice and pay 0% instead of handing 2.9% to a card processor."
      ],
      [
        "Fast enough between stops",
        "Saved crew-day and stump rates let you send the bid in four minutes from the truck."
      ]
    ],
    "limitTitle": "No arborist GIS tree-mapping or fleet maintenance logs.",
    "limitBody": "KovaQuote gives small tree crews fast phone quotes, written sign-off, 0%-fee invoices, and unpaid tracking.",
    "closeTitle": "Send your next tree bid before pulling away from the curb."
  },
  {
    "num": "11",
    "slug": "fencing",
    "name": "Fencing",
    "hubLine": "Wood privacy, vinyl, chain-link, gates, and post repairs quoted by the linear foot.",
    "metaTitle": "Quoting software for fence contractors — KovaQuote",
    "metaDesc": "Build fence quotes by the linear foot on your phone for wood, vinyl, and chain-link installs. Lock material pricing and keep 100% of every check.",
    "eyebrow": "11 / Fencing",
    "h1": "Quote linear footage, gates, and tear-out before digging.",
    "lead": "Price cedar, vinyl, or chain-link runs by the foot with clear valid-until dates so lumber swings never eat your margin.",
    "screen": "estimate",
    "screenAlt": "KovaQuote estimate screen showing linear-foot quantities and totals",
    "jobsEyebrow": "Common fence jobs",
    "jobsHeading": "Built for residential fence installers and repair crews.",
    "jobs": [
      [
        "01",
        "6 ft cedar or pine privacy fences",
        "Linear footage, concrete-set posts, rails, and pickets itemized clearly."
      ],
      [
        "02",
        "Vinyl and aluminum panels",
        "Panel runs, steel-reinforced gate posts, and latch hardware priced per section."
      ],
      [
        "03",
        "Walk and double drive gates",
        "Heavy hinges, drop rods, and steel frames separated from straight runs."
      ],
      [
        "04",
        "Old fence tear-out and haul-away",
        "Post pulling and dump disposal priced separately so labor stays transparent."
      ],
      [
        "05",
        "Storm post and section repairs",
        "Rotted post swaps and wind-damaged panel rebuilds quoted on site."
      ]
    ],
    "exampleLabel": "Example fencing quote (sample data)",
    "exampleHeading": "160 ft cedar privacy fence with walk gate",
    "exampleIntro": "Breaking out tear-out, footage, and gate hardware makes a $6,000+ fence bid easy for a homeowner to understand and sign.",
    "exampleRows": [
      [
        "Remove and haul away existing wood fence",
        "160 lin ft",
        "$880.00"
      ],
      [
        "6 ft western red cedar privacy fence (posts in concrete)",
        "160 lin ft",
        "$5,440.00"
      ],
      [
        "4 ft framed cedar walk gate with heavy latch",
        "1 gate",
        "$420.00"
      ],
      [
        "Tax on materials (7.5%)",
        "—",
        "$247.50"
      ]
    ],
    "exampleTotal": "$6,987.50",
    "exampleCaption": "Sample fence installation quote. Valid-until date protects lumber and post pricing.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Why small fence shops keep quoting fast and direct.",
    "realities": [
      [
        "Protect lumber pricing with expiration dates",
        "Cedar and concrete prices move. Every quote carries an explicit valid-until date."
      ],
      [
        "Keep $200 on a $7,000 fence",
        "Skip 2.9% card fees by listing check, Zelle, or bank transfer right on your invoice."
      ],
      [
        "Clear property-line notes",
        "Written approval locks footage, gate swing, and homeowner locate responsibility before post holes start."
      ]
    ],
    "limitTitle": "No 3D fence-drawing tools or supplier EDI ordering.",
    "limitBody": "KovaQuote stays simple: phone quotes, written approvals, 1-tap zero-fee invoices, and unpaid follow-up.",
    "closeTitle": "Text your next fence bid while rolling up the tape."
  },
  {
    "num": "12",
    "slug": "concrete",
    "name": "Concrete & Masonry",
    "hubLine": "Driveways, patios, sidewalks, stamped slabs, and block repairs quoted by the square foot.",
    "metaTitle": "Quoting software for concrete crews — KovaQuote",
    "metaDesc": "Quote concrete driveways, patios, tear-outs, and masonry repairs on your phone. Keep 100% of big-ticket checks with 0% payment fees.",
    "eyebrow": "12 / Concrete & Masonry",
    "h1": "Quote tear-out, base prep, and pour thickness cleanly.",
    "lead": "Price square footage, rebar, gravel base, and pump truck lines on your phone. Get signed approval before scheduling ready-mix.",
    "screen": "invoice",
    "screenAlt": "KovaQuote zero-fee invoice with direct bank transfer and check instructions",
    "jobsEyebrow": "Common concrete work",
    "jobsHeading": "Built for flatwork, patio, and masonry contractors.",
    "jobs": [
      [
        "01",
        "Driveway tear-out and repour",
        "Old slab demo, haul-away, compacted gravel base, and 4000 PSI pour."
      ],
      [
        "02",
        "Backyard patios and walkways",
        "Broom-finish or stamped concrete priced by square foot with control joints."
      ],
      [
        "03",
        "Steps, stoops, and aprons",
        "Forming, rebar dowels, and crisp edge finishing itemized clearly."
      ],
      [
        "04",
        "Garage slabs and shed pads",
        "Thickened edges, vapor barrier, and wire mesh or #4 rebar grid."
      ],
      [
        "05",
        "Brick and block tuckpointing",
        "Mortar repointing, cap stone resets, and retaining wall repairs."
      ]
    ],
    "exampleLabel": "Example concrete quote (sample data)",
    "exampleHeading": "20x16 broom-finish backyard patio slab",
    "exampleIntro": "Documenting slab thickness, PSI mix, and rebar spacing shows homeowners why your bid will not crack next winter.",
    "exampleRows": [
      [
        "Excavate turf, grade, and compact 4 in crushed stone base",
        "320 sq ft",
        "$960.00"
      ],
      [
        "Form, #4 rebar grid, pour and broom-finish 4 in 4000 PSI slab",
        "320 sq ft",
        "$3,520.00"
      ],
      [
        "Control-joint saw cuts and penetrating cure-and-seal",
        "1 slab",
        "$340.00"
      ],
      [
        "Tax on materials (7.5%)",
        "—",
        "$142.50"
      ]
    ],
    "exampleTotal": "$4,962.50",
    "exampleCaption": "Sample flatwork quote. Signed approval locks mix spec before ordering ready-mix.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Built for small flatwork crews protecting margin.",
    "realities": [
      [
        "Never schedule a mud truck on a vague text",
        "One tap sends a written quote link so the homeowner signs exact dimensions before pour day."
      ],
      [
        "Keep $145+ on a $5,000 patio",
        "Direct check or bank transfer on your invoice means 0% lost to card processing."
      ],
      [
        "Simple to run with dusty hands",
        "Large tap targets and saved per-square-foot rates work fast right from the tailgate."
      ]
    ],
    "limitTitle": "No yardage calculators or batch-plant dispatch integrations.",
    "limitBody": "KovaQuote keeps your estimating, customer sign-off, and zero-fee invoicing clean and fast.",
    "closeTitle": "Send your next flatwork bid before leaving the yard."
  },
  {
    "num": "13",
    "slug": "remodeling",
    "name": "Remodeling & Carpentry",
    "hubLine": "Bath refreshes, decks, trim carpentry, basements, and kitchen updates itemized cleanly.",
    "metaTitle": "Quoting software for remodelers — KovaQuote",
    "metaDesc": "Build remodeling and carpentry quotes on your phone with clear scope, allowances, and exclusions. 0% payment cut on big checks.",
    "eyebrow": "13 / Remodeling & Carpentry",
    "h1": "Keep every allowance and carpentry scope clear in writing.",
    "lead": "Break out demo, framing, trim, and fixture allowances cleanly on your phone. Homeowners sign from one link with zero app friction.",
    "screen": "approval",
    "screenAlt": "Customer approval screen showing itemized remodeling scope and Approve estimate button",
    "jobsEyebrow": "Common carpentry and remodel jobs",
    "jobsHeading": "Built for independent carpenters and small remodelers.",
    "jobs": [
      [
        "01",
        "Bathroom refreshes",
        "Vanity, tile surround, trim, and demo itemized cleanly by phase."
      ],
      [
        "02",
        "Wood and composite decks",
        "Footings, framing, ledger flashing, decking boards, and railings."
      ],
      [
        "03",
        "Finish and trim carpentry",
        "Crown molding, wainscoting, built-in shelving, and interior door packages."
      ],
      [
        "04",
        "Basement framing and drywall",
        "Stud walls, soffits, insulation, and subfloor prep priced clearly."
      ],
      [
        "05",
        "Window and exterior door swaps",
        "Trim-out, flashing tape, low-expansion foam, and haul-away."
      ]
    ],
    "exampleLabel": "Example remodeling quote (sample data)",
    "exampleHeading": "Hall bathroom vanity, tile floor, and trim refresh",
    "exampleIntro": "Clear labor-vs-material allowances prevent arguments when a homeowner picks a pricier tile or faucet mid-project.",
    "exampleRows": [
      [
        "Demo old vanity, floor tile, and haul debris",
        "1 bath",
        "$750.00"
      ],
      [
        "Install cement backer, 12x24 porcelain floor tile, and grout",
        "65 sq ft",
        "$1,430.00"
      ],
      [
        "Set new 48 in vanity, mirror, baseboards, and caulk",
        "1 bath",
        "$980.00"
      ],
      [
        "Setting materials, trim stock, and tax",
        "1 lot",
        "$312.00"
      ]
    ],
    "exampleTotal": "$3,472.00",
    "exampleCaption": "Sample remodeling quote. Homeowner can request scope changes directly on the link.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Simple quoting for remodelers who hate office bloat.",
    "realities": [
      [
        "Stop losing 3% on draw checks",
        "On a $10,000 remodel, 2.9% card fees burn $290. Direct check or ACH instructions keep 100%."
      ],
      [
        "Written change trail",
        "When a client asks to add crown molding or a niche, they submit a change request right on the quote link."
      ],
      [
        "No giant project-management learning curve",
        "Skip $200/month builder suites when you just need clean quotes, signed scope, and fast invoices."
      ]
    ],
    "limitTitle": "No Gantt schedules, architectural blueprints, or subcontractor payroll.",
    "limitBody": "KovaQuote stays focused on fast quotes, written sign-off, 1-tap zero-fee invoices, and unpaid tracking.",
    "closeTitle": "Send your next carpentry quote in four minutes."
  },
  {
    "num": "14",
    "slug": "window-gutter",
    "name": "Window & Gutter Cleaning",
    "hubLine": "Interior/exterior glass, tracks, screens, gutter flushes, and guard installs priced per pane or foot.",
    "metaTitle": "Quoting software for window and gutter cleaners — KovaQuote",
    "metaDesc": "Quote window panes, screen washes, and gutter cleanouts on your phone in minutes. Zero customer login and 0%-cut direct invoices with any payment link.",
    "eyebrow": "14 / Window & Gutter Cleaning",
    "h1": "Count the panes once. Text the quote from the driveway.",
    "lead": "Save your per-pane window, screen, and gutter-flush rates in Settings. Build a neat quote on site and get paid before leaving.",
    "screen": "estimate",
    "screenAlt": "KovaQuote estimate showing gutter flush and exterior cleaning line items",
    "jobsEyebrow": "Common glass and gutter tickets",
    "jobsHeading": "Built for solo window cleaners and exterior maintenance crews.",
    "jobs": [
      [
        "01",
        "Interior and exterior window wash",
        "Per-pane glass cleaning, sill wipe, and French-pane counts priced cleanly."
      ],
      [
        "02",
        "Screen and track detailing",
        "Mesh wash, dry, and deep track vacuuming listed as clear optional lines."
      ],
      [
        "03",
        "Gutter scoop and downspout flush",
        "Hand-cleared troughs, bagged debris, and water-tested downspouts."
      ],
      [
        "04",
        "Hard-water spot removal",
        "Mineral-deposit buffing priced per affected pane."
      ],
      [
        "05",
        "Storefront glass routes",
        "Weekly or biweekly retail glass billed cleanly with 1-tap invoicing."
      ]
    ],
    "exampleLabel": "Example window & gutter quote (sample data)",
    "exampleHeading": "Two-story window wash and full gutter cleanout",
    "exampleIntro": "Separating exterior glass, interior glass, and gutter flushing lets homeowners see clear value on every line.",
    "exampleRows": [
      [
        "Exterior and interior window cleaning (28 panes)",
        "28 panes",
        "$280.00"
      ],
      [
        "Screen removal, wash, and sill wipe-down",
        "18 screens",
        "$72.00"
      ],
      [
        "Two-story gutter cleanout and downspout flush",
        "1 home",
        "$185.00"
      ],
      [
        "Tax (7.5%)",
        "—",
        "$40.28"
      ]
    ],
    "exampleTotal": "$577.28",
    "exampleCaption": "Sample window and gutter bid. One tap converts to a direct-pay invoice.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Built for fast residential routes.",
    "realities": [
      [
        "Quote five homes in a row without paperwork",
        "Saved per-pane and per-story prices let you send the link in two minutes from the van."
      ],
      [
        "Keep 100% of every ticket",
        "Clients pay via any payment link or method right from the invoice with a 0% processing cut."
      ],
      [
        "Easy Friday follow-up",
        "Open the Unpaid tab to see any storefront or residential balances oldest first and nudge in one tap."
      ]
    ],
    "limitTitle": "No GPS route sequencing or automatic card-on-file charging.",
    "limitBody": "KovaQuote keeps quoting, customer approval, zero-fee invoicing, and SMS follow-up fast and simple.",
    "closeTitle": "Quote your next window and gutter job in four minutes."
  },
  {
    "num": "15",
    "slug": "junk-removal",
    "name": "Junk Removal",
    "hubLine": "Truck-load cleanouts, garage hauls, estate clearouts, and appliance drops quoted by volume.",
    "metaTitle": "Quoting software for junk removal crews — KovaQuote",
    "metaDesc": "Quote truck-load junk removal, garage cleanouts, and dump fees on your phone in 2 minutes. Signed on site with 0% payment fees.",
    "eyebrow": "15 / Junk Removal",
    "h1": "Quote the truck load and dump fee before lifting a box.",
    "lead": "Save quarter-load, half-load, full-load, and mattress-disposal rates in Settings. Get signed approval on the driveway before loading.",
    "screen": "invoice",
    "screenAlt": "KovaQuote direct-pay invoice ready for Venmo or Zelle payment on site",
    "jobsEyebrow": "Common hauling jobs",
    "jobsHeading": "Built for junk haulers, dump-trailer, and cleanout crews.",
    "jobs": [
      [
        "01",
        "Garage and basement cleanouts",
        "Volume-based trailer or box-truck load rates plus sweep-up."
      ],
      [
        "02",
        "Estate and eviction clearouts",
        "Multi-load house cleanouts with clear dump-fee and labor lines."
      ],
      [
        "03",
        "Appliance and mattress drops",
        "Single-item curb or inside-carry pickup plus recycling surcharge."
      ],
      [
        "04",
        "Construction debris hauls",
        "Bagged drywall, lumber, and roofing scraps priced by weight or load."
      ],
      [
        "05",
        "Hot tub and shed demos",
        "Cut-up labor plus full haul-away itemized transparently."
      ]
    ],
    "exampleLabel": "Example junk removal quote (sample data)",
    "exampleHeading": "Two-car garage cleanout (3/4 truck load)",
    "exampleIntro": "Locking the load price and specialty-item fees in writing before loading stops haggling once the truck is full.",
    "exampleRows": [
      [
        "3/4 box-truck volume haul (labor and loading included)",
        "1 load",
        "$475.00"
      ],
      [
        "Refrigerator freon-safe recycling surcharge",
        "1 unit",
        "$65.00"
      ],
      [
        "Garage floor broom sweep after load-out",
        "1 area",
        "$45.00"
      ],
      [
        "Tax (7.5%)",
        "—",
        "$43.88"
      ]
    ],
    "exampleTotal": "$628.88",
    "exampleCaption": "Sample hauling bid. Customer signs on the driveway and pays direct with 0% fee.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Built for fast curb-side quotes and same-day cash.",
    "realities": [
      [
        "Signed before the first heavy lift",
        "Homeowners tap Approve estimate on their phone in 30 seconds so price is settled before you load."
      ],
      [
        "Zero 3% fee on cash-flow jobs",
        "Get paid by Zelle, Venmo, Cash App, or check before closing the truck doors."
      ],
      [
        "Simple enough for any crew lead",
        "No complicated dispatch dashboard needed just to send a load quote and receipt."
      ]
    ],
    "limitTitle": "No dump-scale ticket scanning or live truck GPS tracking.",
    "limitBody": "KovaQuote handles fast load quotes, written approvals, 0%-fee invoices, and unpaid follow-up.",
    "closeTitle": "Send your next hauling quote before opening the tailgate."
  },
  {
    "num": "16",
    "slug": "pool-service",
    "name": "Pool Service",
    "hubLine": "Pump swaps, filter cleans, green-to-clean recoveries, heater installs, and weekly care.",
    "metaTitle": "Quoting software for pool service pros — KovaQuote",
    "metaDesc": "Quote pool pump swaps, filter cleans, green-to-clean jobs, and heater repairs on your phone. Zero card fees on direct pay.",
    "eyebrow": "16 / Pool Service",
    "h1": "Quote the pump swap from the equipment pad.",
    "lead": "Price variable-speed pumps, salt cells, cartridge cleans, and green-pool recoveries on your phone and text one link to the homeowner.",
    "screen": "estimate",
    "screenAlt": "KovaQuote phone estimate builder for pool equipment repair",
    "jobsEyebrow": "Common pool service tickets",
    "jobsHeading": "Built for independent pool techs and repair operators.",
    "jobs": [
      [
        "01",
        "Variable-speed pump installs",
        "Pump unit, unions, plumbing tie-in, wiring hookup, and schedule programming."
      ],
      [
        "02",
        "Green-to-clean algae recoveries",
        "Shock chemicals, floc/vac-to-waste visits, and filter tear-down itemized cleanly."
      ],
      [
        "03",
        "Filter cleans and grid swaps",
        "Cartridge or DE filter disassembly, wash, O-ring lube, and pressure check."
      ],
      [
        "04",
        "Salt cell and heater repairs",
        "Replacement salt cells, igniters, thermistors, and bypass valves."
      ],
      [
        "05",
        "Spring openings and winterizing",
        "Cover pull, plug removal, line blow-out, and startup chemical balance."
      ]
    ],
    "exampleLabel": "Example pool service quote (sample data)",
    "exampleHeading": "Variable-speed pool pump replacement",
    "exampleIntro": "Homeowners are often at work when you spot a failing pump motor. One text link gets written approval the same afternoon.",
    "exampleRows": [
      [
        "1.85 HP variable-speed pool pump",
        "1 unit",
        "$1,390.00"
      ],
      [
        "Remove old motor, new 2 in unions, PVC tie-in, and wire",
        "1 install",
        "$385.00"
      ],
      [
        "Program daily filtration speeds and leak-test pad",
        "1 startup",
        "$75.00"
      ],
      [
        "Tax on equipment (7.5%)",
        "—",
        "$104.25"
      ]
    ],
    "exampleTotal": "$1,954.25",
    "exampleCaption": "Sample pool repair bid. Homeowner approves from work with no login required.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Built for pool techs working solo on the route.",
    "realities": [
      [
        "Approved while the homeowner is at work",
        "Text the quote link from your real number so they sign from their desk before you buy the pump."
      ],
      [
        "Keep $58 on every pump install",
        "List Zelle, Venmo, or check on your invoice and pay 0% instead of losing 2.9% to card fees."
      ],
      [
        "Track overdue repairs oldest first",
        "The Unpaid list surfaces open repair invoices cleanly so nothing gets lost during peak summer."
      ]
    ],
    "limitTitle": "No chemical LSI dosing logs or weekly route-stop apps.",
    "limitBody": "KovaQuote handles equipment quotes, written sign-off, 1-tap zero-fee invoices, and unpaid reminders cleanly.",
    "closeTitle": "Send your next pool repair quote from the pad."
  },
  {
    "num": "17",
    "slug": "pest-control",
    "name": "Pest Control",
    "hubLine": "Rodent exclusions, termite treatments, mosquito sprays, and wasp removals quoted on site.",
    "metaTitle": "Quoting software for pest control pros — KovaQuote",
    "metaDesc": "Build pest control quotes on your phone for exclusions, cleanouts, and treatments. Get signed fast with no login and 0% payment cut.",
    "eyebrow": "17 / Pest Control",
    "h1": "Quote the exclusion and treatment before leaving the yard.",
    "lead": "Itemize entry-point sealing, bait stations, and follow-up visits clearly on your phone so homeowners approve on the spot.",
    "screen": "approval",
    "screenAlt": "Customer approval screen for a residential pest exclusion quote",
    "jobsEyebrow": "Common pest tickets",
    "jobsHeading": "Built for independent pest and wildlife operators.",
    "jobs": [
      [
        "01",
        "Rodent exclusion and sealing",
        "Hardware cloth, steel wool, door sweeps, and gable-vent screening."
      ],
      [
        "02",
        "Perimeter ant and spider sprays",
        "Initial interior/exterior knock-down plus entry-point barrier."
      ],
      [
        "03",
        "Wasp, hornet, and yellowjacket",
        "Nest treatment, physical removal, and eave dusting priced clearly."
      ],
      [
        "04",
        "Mosquito and tick yard treatments",
        "Backyard foliage barrier priced by lot size."
      ],
      [
        "05",
        "Attic trapping and sanitation",
        "Trap placement, check visits, and localized spot cleanup."
      ]
    ],
    "exampleLabel": "Example pest control quote (sample data)",
    "exampleHeading": "Residential rodent exclusion and trapping package",
    "exampleIntro": "Spelling out entry-point sealing vs trap-check visits shows homeowners exactly what solves the problem permanently.",
    "exampleRows": [
      [
        "Seal 6 foundation, utility-line, and garage-trim entry points",
        "1 home",
        "$495.00"
      ],
      [
        "Interior snap-trap placement and 2 exterior bait stations",
        "1 setup",
        "$185.00"
      ],
      [
        "Two follow-up trap-check and removal visits (7 and 14 days)",
        "2 visits",
        "$160.00"
      ],
      [
        "Tax on materials (7.5%)",
        "—",
        "$22.50"
      ]
    ],
    "exampleTotal": "$862.50",
    "exampleCaption": "Sample pest exclusion quote. Signed approval locks visit count and scope.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Simple quoting without enterprise pest-software fees.",
    "realities": [
      [
        "No $150/month office suite needed",
        "Solo and small pest businesses start free for 5 quotes a month and pay flat $19/month Unlimited."
      ],
      [
        "Clear visit counts in writing",
        "Homeowners see exact follow-up visit counts before signing, preventing billing confusion."
      ],
      [
        "Direct pay with 0% cut",
        "Turn approved jobs into invoices in one tap and take Zelle, Venmo, or check with zero fees."
      ]
    ],
    "limitTitle": "No state pesticide-application logbooks or barcode station scanning.",
    "limitBody": "KovaQuote stays simple: phone quotes, written approvals, 0%-fee invoices, and oldest-first follow-up.",
    "closeTitle": "Send your next pest quote before pulling out of the drive."
  },
  {
    "num": "18",
    "slug": "flooring",
    "name": "Flooring",
    "hubLine": "LVP installs, hardwood refinishing, tile floors, carpet, and subfloor leveling priced by square foot.",
    "metaTitle": "Quoting software for flooring installers — KovaQuote",
    "metaDesc": "Quote LVP, hardwood, tile, and subfloor prep by the square foot on your phone. Lock written scope and keep 100% of every check.",
    "eyebrow": "18 / Flooring",
    "h1": "Quote demo, subfloor prep, and square footage clearly.",
    "lead": "Price LVP, hardwood, transitions, and baseboard reset on your phone right after measuring. Get signed approval before ordering pallets.",
    "screen": "invoice",
    "screenAlt": "KovaQuote zero-fee invoice for a residential flooring installation",
    "jobsEyebrow": "Common flooring tickets",
    "jobsHeading": "Built for LVP, hardwood, tile, and carpet installers.",
    "jobs": [
      [
        "01",
        "LVP and laminate installations",
        "Click-lock plank install, underlayment, transitions, and quarter-round."
      ],
      [
        "02",
        "Hardwood sanding and refinishing",
        "Drum sand, stain, and three coats of waterborne or oil poly per square foot."
      ],
      [
        "03",
        "Carpet tear-out and haul-away",
        "Old carpet, pad, tack-strip removal, and disposal separated cleanly."
      ],
      [
        "04",
        "Subfloor leveling and squeak fix",
        "Self-leveling compound bags and screw-down labor documented up front."
      ],
      [
        "05",
        "Porcelain and ceramic tile",
        "Uncoupling membrane, thinset, grout, and threshold transitions."
      ]
    ],
    "exampleLabel": "Example flooring quote (sample data)",
    "exampleHeading": "Main-level LVP install with carpet tear-out",
    "exampleIntro": "Separating carpet demo, subfloor prep, and quarter-round trim makes a $4,000+ flooring bid crystal clear.",
    "exampleRows": [
      [
        "Remove and dispose of old carpet, pad, and tack strips",
        "780 sq ft",
        "$780.00"
      ],
      [
        "Install customer-supplied LVP flooring and vapor barrier",
        "780 sq ft",
        "$2,730.00"
      ],
      [
        "Install white shoe molding and three flush stair/door transitions",
        "1 floor",
        "$465.00"
      ],
      [
        "Subfloor leveling allowance (up to 2 bags) + tax",
        "1 lot",
        "$184.50"
      ]
    ],
    "exampleTotal": "$4,159.50",
    "exampleCaption": "Sample flooring install quote. Customer approves in two taps with no login.",
    "realityEyebrow": "Field reality",
    "realityHeading": "Built for independent flooring crews protecting margin.",
    "realities": [
      [
        "Keep $120+ on a $4,000 floor",
        "Direct check, Zelle, or bank transfer instructions keep 100% instead of losing 2.9% to card fees."
      ],
      [
        "Subfloor prep clearly documented",
        "Listing your leveling-bag allowance up front avoids awkward conversations once the old carpet comes up."
      ],
      [
        "Quote right after measuring",
        "Send a neat line-item link from the driveway instead of typing estimates at 9 p.m."
      ]
    ],
    "limitTitle": "No laser room-diagram apps or warehouse inventory tracking.",
    "limitBody": "KovaQuote keeps quoting, written customer sign-off, 0%-fee invoicing, and follow-up simple on any phone.",
    "closeTitle": "Send your next flooring bid before leaving the house."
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
        <h1 id="ind-hub-heading" class="hiw-statement">Built for solo and small businesses across 18 service trades.</h1>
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
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="btn btn-secondary" href="/pricing">See pricing</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  return marketingShell({
    title: "Industries — Quoting software for service trades | KovaQuote",
    description: "Phone-first quoting and 0%-fee invoicing for 18 service trades including plumbing, electrical, HVAC, roofing, painting, and more. Free for 5 quotes/mo.",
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

  const otherTradesHtml = TRADES.filter((t) => t.slug !== slug).slice(0, 5).map((t) => `<li class="trade-row">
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
        <div style="margin-top:var(--s-24);"><a class="link-underlined" href="/industries">See all 18 trades &rarr;</a></div>
      </div>
    </section>

    <section class="band band-paper close-band" aria-labelledby="ind-close-heading">
      <div class="container">
        <div class="close-inner">
          <h2 id="ind-close-heading" class="display-h2 close-title">${escapeHtml(trade.closeTitle)}</h2>
          <div class="close-actions">
            <a class="btn btn-primary" href="/signup">Start free &mdash; no card</a>
            <a class="btn btn-secondary" href="/pricing">See pricing</a>
          </div>
          <p class="hero-friction">Free for 5 quotes a month. No card.</p>
        </div>
      </div>
    </section>
  `;

  const relatedBand = renderRelatedSeoBand(trade.slug, `Related ${trade.name.toLowerCase()} guides and templates`);
  const INDUSTRY_CALCULATOR = {
    "pressure-washing": ["pressure-washing", "pressure washing"],
    cleaning: ["house-cleaning", "house cleaning"],
    landscaping: ["lawn-care", "lawn care"],
    painting: ["painting", "painting"],
    handyman: ["handyman", "handyman"],
    "window-gutter": ["window-cleaning", "window cleaning"],
  };
  const calc = INDUSTRY_CALCULATOR[trade.slug];
  const calcBand = calc
    ? `<section class="band band-paper"><div class="container"><p class="calc-link-note">Want to run the numbers? Use the free <a href="/calculators/${calc[0]}">${calc[1]} pricing calculator</a>.</p></div></section>`
    : "";
  const fullBodyHtml = bodyHtml + relatedBand + calcBand;

  return marketingShell({
    title: trade.metaTitle,
    description: trade.metaDesc,
    canonicalPath: `/industries/${trade.slug}`,
    currentPath: `/industries/${trade.slug}`,
    bodyHtml: fullBodyHtml,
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
