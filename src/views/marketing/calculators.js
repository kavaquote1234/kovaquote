import { canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";
import { marketingShell } from "../marketingShell.js";
import { breadcrumbJsonLd, orgJsonLdObject } from "./helpers.js";

export const CALCULATOR_SLUGS = [
  "pressure-washing",
  "house-cleaning",
  "lawn-care",
  "painting",
  "handyman",
  "window-cleaning",
];

export const CALCULATORS = [
  {
    slug: "pressure-washing",
    name: "Pressure washing",
    title: "Pressure Washing Price Calculator (Free) | KovaQuote",
    description: "Price a pressure washing job from your own rates per square foot, add-ons, and minimum charge. Free, no signup. Turn the result into a quote.",
    h1: "Pressure Washing Price Calculator",
    intro: "Price a pressure washing job from the size of each surface and your own rates. Add stain treatment, sealing, or gutter brightening, check the total against your minimum charge, and turn the result into a quote. No signup needed.",
    generator: "pressure-washing",
    helper: "Opens the free quote generator with these lines filled in. You can edit every line, print it, or save it as a PDF. No account needed to print.",
  },
  {
    slug: "house-cleaning",
    name: "House cleaning",
    title: "House Cleaning Price Calculator (Free) | KovaQuote",
    description: "Price a house cleaning job from hours, cleaners, your hourly rate, overhead, supplies, add-ons, and visits. Free, no signup. Turn it into a quote.",
    h1: "House Cleaning Price Calculator",
    intro: "Price a house cleaning from the hours it takes, how many cleaners work it, and your own hourly rate. Add overhead, supplies, travel, and add-ons, set a minimum if you use one, and turn the result into a quote. No signup needed.",
    generator: "cleaning",
    helper: "Opens the free quote generator with these lines filled in. You can edit every line, print it, or save it as a PDF. No account needed to print.",
  },
  {
    slug: "lawn-care",
    name: "Lawn care",
    title: "Lawn Care Price Calculator (Free) | KovaQuote",
    description: "Price lawn care from mowing visits, edging, cleanups, and your own prices per service, with an optional minimum charge. Free, no signup.",
    h1: "Lawn Care Price Calculator",
    intro: "Price a lawn care job or a run of visits from your own prices for mowing, edging, cleanups, and treatments. Check the total against your minimum charge, and turn the result into a quote. No signup needed.",
    generator: "landscaping",
    helper: "Opens the free landscaping quote generator with these lines filled in. You can edit every line, print it, or save it as a PDF. No account needed to print.",
  },
  {
    slug: "painting",
    name: "Painting",
    title: "Painting Price Calculator (Free) | KovaQuote",
    description: "Price a painting job from prep hours, painting hours, your labor rate, overhead, materials, and margin. Free, no signup. Turn the result into a quote.",
    h1: "Painting Price Calculator",
    intro: "Price a painting job from your prep hours, painting hours, labor rate, overhead, and materials, then add a margin if you use one. Turn the result into a quote with prep, labor, and materials on their own lines. No signup needed.",
    generator: "painting",
    helper: "Opens the free quote generator with these lines filled in. You can edit every line, print it, or save it as a PDF. No account needed to print.",
  },
  {
    slug: "handyman",
    name: "Handyman",
    title: "Handyman Price Calculator (Free) | KovaQuote",
    description: "Price a handyman job or punch list with flat-rate tasks or hourly labor, plus trip fee, materials, and a minimum charge. Free, no signup.",
    h1: "Handyman Price Calculator",
    intro: "Price a handyman job or punch list with flat prices for each task or by the hour. Add your trip fee and materials, check the total against your minimum, and turn the result into a quote. No signup needed.",
    generator: "handyman",
    helper: "Opens the free quote generator with these lines filled in. You can edit every line, print it, or save it as a PDF. No account needed to print.",
  },
  {
    slug: "window-cleaning",
    name: "Window cleaning",
    title: "Window Cleaning Price Calculator (Free) | KovaQuote",
    description: "Price a window cleaning job from pane or window counts, your own rates, hard-to-reach windows, screens, and extras. Free, no signup.",
    h1: "Window Cleaning Price Calculator",
    intro: "Price a window cleaning job from your pane or window counts and your own rates. Add hard-to-reach windows, screens, tracks, and stain removal, check the total against your minimum, and turn the result into a quote. No signup needed.",
    generator: "cleaning",
    helper: "Opens the free cleaning quote generator with these lines filled in. You can edit every line, print it, or save it as a PDF. No account needed to print.",
  },
];

function field(id, label, opts = {}) {
  const help = opts.help ? '<p class="calc-help" id="' + id + '-help">' + escapeHtml(opts.help) + "</p>" : "";
  if (opts.type === "select") {
    const options = (opts.options || []).map((o) => '<option value="' + escapeHtml(o) + '"' + (o === opts.value ? " selected" : "") + ">" + escapeHtml(o) + "</option>").join("");
    return '<div class="field calc-field"><label for="' + id + '">' + escapeHtml(label) + '</label><select id="' + id + '" name="' + id + '">' + options + "</select>" + help + "</div>";
  }
  if (opts.type === "checkbox") {
    return '<div class="field calc-field calc-check"><label><input id="' + id + '" name="' + id + '" type="checkbox"> ' + escapeHtml(label) + "</label>" + help + "</div>";
  }
  const value = opts.value == null ? "" : String(opts.value);
  const placeholder = opts.placeholder ? ' placeholder="' + escapeHtml(opts.placeholder) + '"' : "";
  const max = opts.maxlength ? ' maxlength="' + opts.maxlength + '"' : "";
  const mode = opts.text ? "" : ' inputmode="' + (opts.whole ? "numeric" : "decimal") + '"';
  const described = ' aria-describedby="' + id + '-error' + (opts.help ? " " + id + "-help" : "") + '"';
  return '<div class="field calc-field"><label for="' + id + '">' + escapeHtml(label) + '</label><input id="' + id + '" name="' + id + '" type="text"' + mode + placeholder + max + ' value="' + escapeHtml(value) + '" autocomplete="off"' + described + '><p class="calc-error" id="' + id + '-error" hidden></p>' + help + "</div>";
}

function more(inner) {
  return '<div class="calc-more" data-calc-more hidden>' + inner + '</div><button type="button" class="btn btn-secondary calc-more-toggle" data-calc-more-toggle aria-expanded="false">Add more</button>';
}

function taskRow(n) {
  return '<div class="calc-task" data-task-row="' + n + '">' +
    field("hm-task-" + n + "-name", "Task", { text: true, maxlength: 80 }) +
    '<div class="calc-task-nums">' +
    field("hm-task-" + n + "-qty", "Quantity (each)", { value: "1" }) +
    field("hm-task-" + n + "-price", "Your price per task ($ each)", { placeholder: "Your price" }) +
    "</div>" +
    '<button type="button" class="btn btn-secondary calc-remove-task" data-remove-task>Remove</button>' +
    "</div>";
}

function formHtml(slug) {
  if (slug === "pressure-washing") {
    return "<h2>Surfaces</h2>" +
      field("pw-driveway-area", "Driveway area (sq ft)", { value: "0" }) +
      field("pw-driveway-rate", "Your driveway rate ($ per sq ft)", { placeholder: "Your rate" }) +
      field("pw-walks-area", "Walkways, patio, and porch area (sq ft)", { value: "0" }) +
      field("pw-walks-rate", "Your rate for walkways, patio, and porch ($ per sq ft)", { placeholder: "Your rate" }) +
      field("pw-minimum", "Your minimum charge (optional) ($)", { placeholder: "Your minimum" }) +
      more(
        field("pw-siding-area", "Siding or house wash area (sq ft)", { value: "0" }) +
        field("pw-siding-rate", "Your siding or house wash rate ($ per sq ft)", { placeholder: "Your rate" }) +
        field("pw-fence-area", "Fence or deck area (sq ft)", { value: "0" }) +
        field("pw-fence-rate", "Your fence or deck rate ($ per sq ft)", { placeholder: "Your rate" }) +
        field("pw-other-name", "Other surface name (optional)", { text: true, maxlength: 60 }) +
        field("pw-other-area", "Other surface area (sq ft)", { value: "0" }) +
        field("pw-other-rate", "Your rate for the other surface ($ per sq ft)", { placeholder: "Your rate" }) +
        "<h2>Add-ons</h2>" +
        field("pw-stain-qty", "Oil or rust stain treatment: number of areas (areas)", { value: "0", whole: true }) +
        field("pw-stain-price", "Your price per stain treatment area ($ per area)", { placeholder: "Your rate" }) +
        field("pw-seal-area", "Sealing: area (sq ft)", { value: "0" }) +
        field("pw-seal-rate", "Your sealing rate ($ per sq ft)", { placeholder: "Your rate" }) +
        field("pw-gutter-ft", "Gutter brightening: linear feet (linear ft)", { value: "0" }) +
        field("pw-gutter-rate", "Your gutter brightening rate ($ per linear ft)", { placeholder: "Your rate" }) +
        field("pw-addon-name", "Other add-on name (optional)", { text: true, maxlength: 60 }) +
        field("pw-addon-qty", "Other add-on quantity (each)", { value: "0" }) +
        field("pw-addon-price", "Your price per other add-on ($ each)", { placeholder: "Your rate" })
      );
  }
  if (slug === "house-cleaning") {
    return field("hc-type", "Type of clean", { type: "select", value: "Standard clean", options: ["Standard clean", "Deep clean", "Move-in or move-out clean", "Post-construction clean"] }) +
      field("hc-hours", "Hours per cleaner for one visit (hours)", { value: "0", help: "Include setup and packing up." }) +
      field("hc-cleaners", "Number of cleaners (cleaners)", { value: "1", whole: true }) +
      field("hc-labor-rate", "Your labor rate per hour ($ per hour)", { placeholder: "Your rate" }) +
      field("hc-visits", "Number of visits (visits)", { value: "1", whole: true, help: "Use 1 for a one-time clean. For recurring cleans, enter how many visits the estimate covers." }) +
      more(
        field("hc-overhead-rate", "Your overhead per hour (optional) ($ per hour)", { placeholder: "Your rate", help: "Your monthly overhead divided by the hours you expect to bill in a month." }) +
        field("hc-supplies", "Supplies and travel per visit (optional) ($ per visit)", { placeholder: "Your cost" }) +
        field("hc-oven-qty", "Inside oven: quantity (each)", { value: "0", whole: true }) +
        field("hc-oven-price", "Your price for inside the oven ($ each)", { placeholder: "Your rate" }) +
        field("hc-fridge-qty", "Inside refrigerator: quantity (each)", { value: "0", whole: true }) +
        field("hc-fridge-price", "Your price for inside the refrigerator ($ each)", { placeholder: "Your rate" }) +
        field("hc-windows-qty", "Interior windows: quantity (windows)", { value: "0", whole: true }) +
        field("hc-windows-price", "Your price per interior window ($ per window)", { placeholder: "Your rate" }) +
        field("hc-cabinets-qty", "Inside cabinets: quantity (each)", { value: "0", whole: true }) +
        field("hc-cabinets-price", "Your price for inside cabinets ($ each)", { placeholder: "Your rate" }) +
        field("hc-laundry-qty", "Laundry: quantity (loads)", { value: "0", whole: true }) +
        field("hc-laundry-price", "Your price per load of laundry ($ per load)", { placeholder: "Your rate" }) +
        field("hc-addon-name", "Other add-on name (optional)", { text: true, maxlength: 60 }) +
        field("hc-addon-qty", "Other add-on quantity (each)", { value: "0" }) +
        field("hc-addon-price", "Your price per other add-on ($ each)", { placeholder: "Your rate" }) +
        field("hc-minimum", "Your minimum charge per visit (optional) ($ per visit)", { placeholder: "Your minimum", help: "Checked against the cleaning itself, before add-ons." })
      );
  }
  if (slug === "lawn-care") {
    return field("lc-mow-visits", "Mowing: number of visits (visits)", { value: "1", whole: true, help: "Set to 0 if this estimate has no mowing." }) +
      field("lc-mow-price", "Your price per mowing visit ($ per visit)", { placeholder: "Your price", help: "If your mowing price already includes edging and blowing, leave those at 0." }) +
      field("lc-minimum", "Your minimum charge (optional) ($)", { placeholder: "Your minimum", help: "Checked against the whole estimate." }) +
      more(
        field("lc-edge-qty", "Edging and trimming: quantity (visits)", { value: "0", whole: true }) +
        field("lc-edge-price", "Your price for edging and trimming ($ per visit)", { placeholder: "Your price" }) +
        field("lc-blow-qty", "Blowing clippings off hard surfaces: quantity (visits)", { value: "0", whole: true }) +
        field("lc-blow-price", "Your price for blowing clippings ($ per visit)", { placeholder: "Your price" }) +
        field("lc-leaf-qty", "Leaf cleanup: quantity (visits)", { value: "0", whole: true }) +
        field("lc-leaf-price", "Your price per leaf cleanup ($ per visit)", { placeholder: "Your price" }) +
        field("lc-seasonal-qty", "Seasonal cleanup: quantity (each)", { value: "0", whole: true }) +
        field("lc-seasonal-price", "Your price per seasonal cleanup ($ each)", { placeholder: "Your price" }) +
        field("lc-hedge-qty", "Hedge trimming: quantity (each)", { value: "0", whole: true }) +
        field("lc-hedge-price", "Your price per hedge trimming ($ each)", { placeholder: "Your price" }) +
        field("lc-treatment-qty", "Fertilizer or weed treatment: quantity (applications)", { value: "0", whole: true }) +
        field("lc-treatment-price", "Your price per treatment ($ per application)", { placeholder: "Your price" }) +
        field("lc-other-name", "Other service name (optional)", { text: true, maxlength: 60 }) +
        field("lc-other-qty", "Other service quantity (each)", { value: "0" }) +
        field("lc-other-price", "Your price per other service ($ each)", { placeholder: "Your price" })
      );
  }
  if (slug === "painting") {
    return field("pt-prep-hours", "Prep hours (all workers) (hours)", { value: "0", help: "Cleaning, sanding, patching, caulking, priming, and covering floors and furniture." }) +
      field("pt-paint-hours", "Painting hours (all workers) (hours)", { value: "0", help: "Include every coat and cleanup. Count each worker's hours." }) +
      field("pt-labor-rate", "Your labor rate per hour ($ per hour)", { placeholder: "Your rate" }) +
      more(
        field("pt-overhead-rate", "Your overhead per hour (optional) ($ per hour)", { placeholder: "Your rate", help: "Your monthly overhead divided by the hours you expect to bill in a month." }) +
        field("pt-materials", "Paint and materials cost (optional) ($)", { placeholder: "Your cost", help: "Paint, primer, caulk, filler, tape, plastic, rollers, brushes, and sandpaper, at the prices you pay." }) +
        field("pt-margin", "Margin (optional) (%)", { value: "0", help: "Added on top of materials, labor, and overhead. Leave at 0 if you don't add one." }) +
        field("pt-margin-separate", "Show margin as its own line on the quote", { type: "checkbox", help: "If unchecked, margin is spread across the labor lines so the quote total stays the same." })
      );
  }
  if (slug === "handyman") {
    return '<fieldset class="calc-mode"><legend>Pricing mode</legend>' +
      '<label><input type="radio" name="hm-mode" value="flat" checked> Flat-rate tasks</label>' +
      '<label><input type="radio" name="hm-mode" value="hourly"> Hourly</label>' +
      "</fieldset>" +
      '<div data-hm-flat><div id="hm-tasks">' + taskRow(1) + taskRow(2) + taskRow(3) + '</div><button type="button" class="btn btn-secondary" id="hm-add-task">Add task</button></div>' +
      '<div data-hm-hourly hidden>' +
      field("hm-hours", "Hours on the job (all workers) (hours)", { value: "0", help: "Include setup and cleanup. Count each worker's hours." }) +
      field("hm-hourly-rate", "Your hourly rate ($ per hour)", { placeholder: "Your rate", help: "Include overhead in your hourly rate if you want it covered." }) +
      "</div>" +
      field("hm-trip", "Trip or service call fee (optional) ($)", { placeholder: "Your fee" }) +
      more(
        field("hm-materials", "Materials (optional) ($)", { placeholder: "Your cost", help: "Parts and supplies you provide, at the prices you pay." }) +
        field("hm-minimum", "Your minimum charge (optional) ($)", { placeholder: "Your minimum", help: "Checked against the whole job, including the trip fee and materials." })
      );
  }
  return '<fieldset class="calc-mode"><legend>I count by</legend>' +
    '<label><input type="radio" name="wc-unit" value="panes" checked> Panes</label>' +
    '<label><input type="radio" name="wc-unit" value="windows"> Windows</label>' +
    "</fieldset>" +
    field("wc-exterior-count", "Exterior count (panes or windows)", { value: "0", whole: true }) +
    field("wc-exterior-rate", "Your exterior rate ($ per pane or window)", { placeholder: "Your rate" }) +
    field("wc-interior-count", "Interior count (panes or windows)", { value: "0", whole: true }) +
    field("wc-interior-rate", "Your interior rate ($ per pane or window)", { placeholder: "Your rate" }) +
    more(
      field("wc-hard-count", "Hard-to-reach count (second story, over roofs or decks) (panes or windows)", { value: "0", whole: true, help: "Count these in the exterior or interior count too. This adds your extra charge on top." }) +
      field("wc-hard-rate", "Your extra charge per hard-to-reach pane or window ($ per pane or window)", { placeholder: "Your rate" }) +
      field("wc-screens-qty", "Screens: quantity (screens)", { value: "0", whole: true }) +
      field("wc-screens-price", "Your price per screen ($ per screen)", { placeholder: "Your price" }) +
      field("wc-tracks-qty", "Tracks and sills: quantity (windows)", { value: "0", whole: true }) +
      field("wc-tracks-price", "Your price per window for tracks and sills ($ per window)", { placeholder: "Your price" }) +
      field("wc-stain-qty", "Hard water stain removal: quantity (panes or windows)", { value: "0", whole: true }) +
      field("wc-stain-price", "Your price per pane or window for hard water stain removal ($ per pane or window)", { placeholder: "Your price" }) +
      field("wc-other-name", "Other extra name (optional)", { text: true, maxlength: 60 }) +
      field("wc-other-qty", "Other extra quantity (each)", { value: "0" }) +
      field("wc-other-price", "Your price per other extra ($ each)", { placeholder: "Your price" }) +
      field("wc-minimum", "Your minimum charge (optional) ($)", { placeholder: "Your minimum", help: "Checked against the whole job." })
    );
}

function linkList(items) {
  return "<ul>" + items.map((item) => '<li><a href="' + item[1] + '">' + escapeHtml(item[0]) + "</a></li>").join("") + "</ul>";
}

const COPY = {
  "pressure-washing": {
    how: "<p>Each surface is priced by its area times the rate you enter for that surface. Add-ons are priced the same way: by area, by linear foot, or by the number of areas. The calculator adds them up.</p><p>If you enter a minimum charge and the total comes in below it, the final price is your minimum. A small job still takes a trip, setup, and cleanup, and the minimum is how you cover that.</p><p>The rates are yours. The calculator does not suggest prices. If you want a way to work out your rates from your time, costs, and overhead, read <a href=\"/guides/how-to-price-pressure-washing-jobs\">how to price a pressure washing job</a>.</p>",
    example: "<p>These are example inputs to show the math. They are not market rates or recommended prices.</p><p>A driveway of 800 sq ft at an example $0.20 per sq ft is $160.00. Walkways, patio, and porch of 200 sq ft at an example $0.25 per sq ft is $50.00. A house wash of 1,500 sq ft at an example $0.15 per sq ft is $225.00. One oil stain treatment at an example $50.00 is $50.00. The calculated total is $485.00. The example minimum charge is $400.00, which is lower, so the final price is $485.00.</p>",
    estimate: "<p>List each surface with its size and price, put each add-on on its own line, say what is not included, and give the estimate a valid-until date. Common exclusions for pressure washing are rust stain removal, sealing, gutter brightening, and moving vehicles or furniture.</p>" + linkList([
      ["How to price a pressure washing job", "/guides/how-to-price-pressure-washing-jobs"],
      ["Pressure washing quote template", "/quote-templates/pressure-washing"],
      ["Pressure washing invoice template", "/templates/pressure-washing-invoice"],
      ["KovaQuote for pressure washing", "/industries/pressure-washing"],
    ]),
    faq: [
      ["Does this calculator tell me what to charge per square foot?", "No. You enter your own rates. The calculator does the math and checks the total against your minimum."],
      ["How do I measure a surface?", "Multiply length by width for a rectangle, and split odd shapes into rectangles and add them up. For siding, multiply the wall length by the wall height and subtract large openings if you normally do."],
      ["What if different surfaces take different amounts of work?", "Give each surface its own rate. Concrete, pavers, wood, and siding can each have a separate rate."],
      ["Can I charge a flat price instead?", "Yes. Add it as an other add-on with a quantity of 1 and your flat price, or open the quote generator and enter it there."],
      ["Do I need an account to use this?", "No. The calculator and printing a quote from the generator are free with no signup. Sending a quote as a live e-sign link uses a free KovaQuote account."],
    ],
  },
  "house-cleaning": {
    how: "<p>Start with time. Multiply the hours per cleaner by the number of cleaners to get the total hours for one visit. Multiply those hours by your labor rate, and by your overhead per hour if you track it. Add supplies and travel for the visit.</p><p>If you set a minimum charge per visit and the visit comes in below it, the visit is priced at your minimum. Then multiply by the number of visits, and add each add-on.</p><p>The rates are yours. The calculator does not suggest prices. To work out your hourly rate and overhead from your own costs, read <a href=\"/guides/how-to-price-house-cleaning-jobs\">how to price a house cleaning job</a>.</p>",
    example: "<p>These are example inputs to show the math. They are not market rates or recommended prices.</p><p>A standard clean takes one cleaner 3 hours. At an example labor rate of $25.00 per hour, labor is $75.00. At an example overhead of $8.00 per hour, overhead is $24.00. Example supplies and travel are $10.00. The visit comes to $109.00. Adding one inside-oven add-on at an example $30.00 gives a final price of $139.00.</p>",
    estimate: "<p>Say what kind of clean it is, list each add-on on its own line, and say what is not included. For recurring cleans, say how often you will come and whether the price is per visit. If the first visit takes longer and you charge differently for it, price it as its own estimate.</p>" + linkList([
      ["How to price a house cleaning job", "/guides/how-to-price-house-cleaning-jobs"],
      ["Cleaning quote template", "/quote-templates/cleaning"],
      ["House cleaning invoice template", "/templates/house-cleaning-invoice"],
      ["KovaQuote for cleaning", "/industries/cleaning"],
    ]),
    faq: [
      ["Does this calculator tell me what to charge per hour?", "No. You enter your own labor rate and overhead. The calculator works out the price from the hours and add-ons you enter."],
      ["How do I count hours with more than one cleaner?", "Enter the hours each cleaner works and the number of cleaners. The calculator multiplies them to get total hours."],
      ["How does the minimum charge work?", "It is checked against one visit of the cleaning itself, before add-ons. If the visit is below your minimum, the visit is priced at the minimum."],
      ["Can I price a deep clean differently?", "Yes. Choose the type of clean, then enter the hours that clean takes you and your rate. The type of clean changes the line description on the quote."],
      ["Do I need an account to use this?", "No. The calculator and printing a quote from the generator are free with no signup. Sending a quote as a live e-sign link uses a free KovaQuote account."],
    ],
  },
  "lawn-care": {
    how: "<p>Each service is priced by its quantity times the price you enter for it. Mowing, edging, and cleanups are counted by visit, so an estimate for several visits is easy to total. The calculator adds every service up.</p><p>If you enter a minimum charge and the total comes in below it, the final price is your minimum. A short visit still takes a trip, loading, and unloading.</p><p>The prices are yours. The calculator does not suggest prices. Set each one from your own time, costs, and what you need to earn.</p>",
    example: "<p>These are example inputs to show the math. They are not market rates or recommended prices.</p><p>Four mowing visits at an example $40.00 per visit is $160.00. Edging and trimming on those 4 visits at an example $10.00 is $40.00. One leaf cleanup at an example $75.00 is $75.00. The calculated total is $275.00. The example minimum charge is $150.00, which is lower, so the final price is $275.00.</p>",
    estimate: "<p>List each service on its own line with the number of visits, say how often you will come for recurring work, say what is not included, and give the estimate a valid-until date. When the work is done, list the service dates on the invoice so the customer can match them.</p>" + linkList([
      ["Lawn care invoice template", "/templates/lawn-care-invoice"],
      ["Landscaping quote template", "/quote-templates/landscaping"],
      ["KovaQuote for landscaping", "/industries/landscaping"],
      ["How to write an estimate that gets approved", "/guides/how-to-write-an-estimate"],
    ]),
    faq: [
      ["Does this calculator tell me what to charge per mow?", "No. You enter your own prices. The calculator totals the services and checks the result against your minimum."],
      ["Can I quote a whole season?", "Yes. Enter the number of visits the estimate covers for each service. Say on the quote how often you will come."],
      ["My mowing price includes edging and blowing. How do I enter that?", "Enter your mowing visits and price, and leave edging and blowing at 0."],
      ["Why does the button open the landscaping quote generator?", "The quote generator has a landscaping trade, which covers lawn care lines. You can rename any line once it opens."],
      ["Do I need an account to use this?", "No. The calculator and printing a quote from the generator are free with no signup. Sending a quote as a live e-sign link uses a free KovaQuote account."],
    ],
  },
  painting: {
    how: "<p>Estimate prep and painting separately, because prep often takes as long as painting. Count every worker's hours. Multiply each by your labor rate. Add overhead for the total hours, and add what paint and materials cost you.</p><p>That gives the subtotal. If you add a margin, it is a percentage of the subtotal, added on top.</p><p>The rates are yours. The calculator does not suggest prices. To work out your labor rate and overhead from your own costs, read <a href=\"/guides/how-to-price-painting-jobs\">how to price a painting job</a>.</p>",
    example: "<p>These are example inputs to show the math. They are not market rates or recommended prices.</p><p>A sample interior repaint of two rooms takes 4 prep hours and 10 painting hours. At an example labor rate of $35.00 per hour, prep labor is $140.00 and painting labor is $350.00. At an example overhead of $10.00 per hour for 14 hours, overhead is $140.00. Example paint and materials are $180.00. The subtotal is $810.00. An example margin of 10% adds $81.00, for a final price of $891.00.</p>",
    estimate: "<p>List prep, labor, and paint and materials so the customer can see what they are paying for. Say how many coats are included and which paint will be used. Put exclusions on the estimate, such as drywall repair beyond small patches, wallpaper removal, or extra coats needed for a color change. If the customer adds a room or changes a color after approving, write the change and its price down before doing the work.</p>" + linkList([
      ["How to price a painting job", "/guides/how-to-price-painting-jobs"],
      ["Painting quote template", "/quote-templates/painting"],
      ["Painting invoice template", "/templates/painting-invoice"],
      ["KovaQuote for painting", "/industries/painting"],
    ]),
    faq: [
      ["Does this calculator tell me what to charge per hour?", "No. You enter your own labor rate, overhead, and margin. The calculator adds them up from the hours and materials you enter."],
      ["Should I count prep hours separately?", "Yes. Prep is easy to undercount when it is mixed in with painting time, so the calculator asks for it on its own."],
      ["What is overhead per hour?", "Add up monthly costs that don't belong to one job, such as insurance, vehicle, ladders and sprayers, phone, and software. Divide by the hours you expect to bill in a month."],
      ["Will my customer see the margin on the quote?", "Only if you tick \"Show margin as its own line on the quote.\" Otherwise the margin is spread across the labor lines, and the total stays the same."],
      ["Do I need an account to use this?", "No. The calculator and printing a quote from the generator are free with no signup. Sending a quote as a live e-sign link uses a free KovaQuote account."],
    ],
  },
  handyman: {
    how: "<p>Flat-rate tasks work well when you know how long each task takes, such as hanging a TV, adjusting a door, or patching a small hole. Enter each task, how many, and your price for it.</p><p>Hourly works well when the scope is uncertain, such as a punch list where you find more as you go. Enter the hours and your hourly rate.</p><p>In both modes, the calculator adds your trip or service call fee and materials. If you enter a minimum charge and the total comes in below it, the final price is your minimum.</p><p>The prices are yours. The calculator does not suggest prices. To check a flat task price, estimate the hours, multiply by your hourly rate including overhead, and add materials. More on this in <a href=\"/guides/how-to-price-handyman-jobs\">how to price a handyman job</a>.</p>",
    example: "<p>These are example inputs to show the math. They are not market rates or recommended prices.</p><p>A punch list with an example trip fee of $45.00, drywall patch and paint at an example $85.00, a door adjustment at an example $40.00, TV mounting at an example $90.00, and example materials of $25.00 comes to $285.00.</p>",
    estimate: "<p>Put each task on its own line, and list materials separately from labor so the customer can see both. Say whether fixtures are supplied by you or by the customer. If you bill hourly, say how time is billed and whether there is a minimum. If you find more work on site, tell the customer the price before doing it, and add it as its own line.</p>" + linkList([
      ["How to price a handyman job", "/guides/how-to-price-handyman-jobs"],
      ["Handyman quote template", "/quote-templates/handyman"],
      ["Handyman invoice template", "/templates/handyman-invoice"],
      ["KovaQuote for handyman", "/industries/handyman"],
    ]),
    faq: [
      ["Should I charge flat rate or hourly?", "Flat rate fits tasks you know well, and the customer sees one price up front. Hourly fits work where the scope is uncertain. Some handymen use flat prices for common tasks and hourly for anything open-ended."],
      ["Does this calculator tell me what to charge?", "No. You enter your own task prices, hourly rate, trip fee, and minimum."],
      ["How do I include overhead?", "In hourly mode, build overhead into your hourly rate. In flat-rate mode, build it into each task price."],
      ["Can I add more tasks?", "Yes. Use Add task for up to 20 tasks. You can also add lines in the quote generator after you turn the result into a quote."],
      ["Do I need an account to use this?", "No. The calculator and printing a quote from the generator are free with no signup. Sending a quote as a live e-sign link uses a free KovaQuote account."],
    ],
  },
  "window-cleaning": {
    how: "<p>Pick whether you count panes or windows, then enter the exterior and interior counts and your rate for each. Hard-to-reach windows are counted in the exterior or interior count, and the hard-to-reach line adds your extra charge on top for the extra time and care.</p><p>Screens, tracks and sills, hard water stain removal, and any other extra are priced on their own lines. The calculator adds everything up.</p><p>If you enter a minimum charge and the total comes in below it, the final price is your minimum. A small job still takes a trip and setup.</p><p>The rates are yours. The calculator does not suggest prices. To work out your rates from your time, costs, and overhead, read <a href=\"/guides/how-to-price-window-cleaning-jobs\">how to price a window cleaning job</a>.</p>",
    example: "<p>These are example inputs to show the math. They are not market rates or recommended prices.</p><p>Thirty exterior panes at an example $4.00 per pane is $120.00. Thirty interior panes at an example $3.00 per pane is $90.00. Ten screens at an example $2.00 each is $20.00. The calculated total is $230.00. The example minimum charge is $150.00, which is lower, so the final price is $230.00.</p>",
    estimate: "<p>Show the count and the unit, list each extra on its own line, say what is not included, and say how long the price is good for.</p>" + linkList([
      ["How to price a window cleaning job", "/guides/how-to-price-window-cleaning-jobs"],
      ["Window cleaning estimate template", "/templates/window-cleaning-estimate"],
      ["Window cleaning invoice template", "/templates/window-cleaning-invoice"],
      ["KovaQuote for window and gutter cleaning", "/industries/window-gutter"],
    ]),
    faq: [
      ["Should I count panes or windows?", "Either works. Pick one and use it for every count and every rate, so the quote is clear to the customer."],
      ["Does this calculator tell me what to charge per pane?", "No. You enter your own rates. The calculator totals the counts and extras and checks the result against your minimum."],
      ["How do I price second-story windows?", "Count them in the exterior or interior count, then enter them again as hard-to-reach with your extra charge per pane or window."],
      ["Why does the button open the cleaning quote generator?", "The quote generator does not have a separate window cleaning trade. The cleaning generator takes the window cleaning lines, and you can rename any line once it opens."],
      ["Do I need an account to use this?", "No. The calculator and printing a quote from the generator are free with no signup. Sending a quote as a live e-sign link uses a free KovaQuote account."],
    ],
  },
};

function others(slug) {
  const links = CALCULATORS.filter((c) => c.slug !== slug).map((c) => '<li><a href="/calculators/' + c.slug + '">' + escapeHtml(c.name) + "</a></li>").join("");
  return '<p><a href="/calculators">All pricing calculators</a></p><ul class="calc-others">' + links + "</ul>";
}

function kovaBlock(slug) {
  return '<section class="band band-paper" aria-labelledby="calc-kova-heading"><div class="container calc-prose">' +
    '<h2 id="calc-kova-heading">Send it as a quote your customer can approve</h2>' +
    "<p>In KovaQuote, you text your customer a link. They approve and e-sign from the link with no account, and one tap turns the approved estimate into an invoice. Your customer pays you directly, and KovaQuote takes 0% of payments.</p>" +
    '<p>Free for 5 estimates a month, no card. Unlimited: $19/month or $149/year. <a href="/pricing">See pricing</a> · <a href="/signup?utm_source=site&amp;utm_medium=calculator&amp;utm_campaign=' + slug + '">Start free</a></p>' +
    "</div></section>";
}

export function renderCalculatorsHubPage() {
  const base = canonicalBaseUrl();
  const cards = CALCULATORS.map((c) => {
    const first = c.intro.split(". ")[0] + ".";
    return '<li class="calc-card"><a href="/calculators/' + c.slug + '"><h2>' + escapeHtml(c.name) + "</h2><p>" + escapeHtml(first) + "</p></a></li>";
  }).join("");
  const guides = [
    ["How to price a pressure washing job", "/guides/how-to-price-pressure-washing-jobs"],
    ["How to price a house cleaning job", "/guides/how-to-price-house-cleaning-jobs"],
    ["How to price a painting job", "/guides/how-to-price-painting-jobs"],
    ["How to price a handyman job", "/guides/how-to-price-handyman-jobs"],
    ["How to price a window cleaning job", "/guides/how-to-price-window-cleaning-jobs"],
  ];
  const bodyHtml = [
    '<link rel="stylesheet" href="/calculators.css">',
    '<section class="hiw-intro band-paper calc-hero">',
    '<div class="container">',
    '<nav class="breadcrumb mono" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>Calculators</span></nav>',
    '<p class="eyebrow">Free · No signup</p>',
    '<h1 class="hiw-statement">Free Pricing Calculators</h1>',
    '<p class="hiw-sub">Work out a price from your own rates, time, and costs. Pick your trade, enter the job, and turn the result into a quote. No signup needed.</p>',
    "</div></section>",
    '<section class="band band-raised"><div class="container"><ul class="calc-cards">' + cards + "</ul>",
    '<div class="calc-prose"><h2>Prefer to read the method first?</h2>' + linkList(guides) + "</div></div></section>",
  ].join("\n");
  return marketingShell({
    title: "Free Pricing Calculators for Service Businesses | KovaQuote",
    description: "Free pricing calculators for pressure washing, house cleaning, lawn care, painting, handyman, and window cleaning. Enter your own rates. No signup.",
    canonicalPath: "/calculators",
    currentPath: "/calculators",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Calculators", path: "/calculators" }], base),
    ],
  });
}

export function renderCalculatorPage(slug) {
  const calc = CALCULATORS.find((c) => c.slug === slug);
  if (!calc) return null;
  const copy = COPY[slug];
  const base = canonicalBaseUrl();
  const href = "/free-quote-generator/" + calc.generator + "?utm_source=site&amp;utm_medium=calculator&amp;utm_campaign=" + slug;
  const faqHtml = copy.faq.map((item) => "<h3>" + escapeHtml(item[0]) + "</h3><p>" + escapeHtml(item[1]) + "</p>").join("");
  const bodyHtml = [
    '<link rel="stylesheet" href="/calculators.css">',
    '<section class="calc-page" id="pricing-calculator" data-calculator="' + slug + '" data-generator="' + calc.generator + '">',
    '<div class="container">',
    '<nav class="breadcrumb mono" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/calculators">Calculators</a><span aria-hidden="true">/</span><span>' + escapeHtml(calc.name) + "</span></nav>",
    '<p class="eyebrow">Free · No signup</p>',
    "<h1>" + escapeHtml(calc.h1) + "</h1>",
    '<p class="lead">' + escapeHtml(calc.intro) + "</p>",
    '<div class="calc-layout">',
    '<form class="calc-form" id="calc-form" novalidate>',
    "<h2>Enter the job</h2>",
    formHtml(slug),
    '<button type="button" class="calc-clear" id="calc-clear">Clear</button>',
    "</form>",
    '<div class="calc-result-wrap">',
    '<h2 id="calc-result-heading">Your price</h2>',
    '<div class="calc-result" id="calc-result" aria-live="polite"><p>Enter the job details and your rates to see a price.</p></div>',
    '<div class="calc-handoff" id="calc-handoff">',
    '<a class="btn btn-primary calc-quote" id="calc-quote" href="' + href + '" aria-disabled="true">Turn this into a quote</a>',
    '<p class="calc-help">' + escapeHtml(calc.helper) + "</p>",
    "</div>",
    '<div class="calc-confirm" id="calc-confirm" hidden tabindex="-1">',
    "<p>You have a quote draft saved in the quote generator. Replace it with this calculation?</p>",
    '<a class="btn btn-primary" id="calc-replace" href="' + href + '">Replace and open quote</a>',
    '<a class="btn btn-secondary" id="calc-keep" href="' + href + '">Keep my draft and open quote</a>',
    "</div>",
    "</div></div></div></section>",
    '<section class="band band-paper"><div class="container calc-prose"><h2>How this calculator works</h2>' + copy.how + "</div></section>",
    '<section class="band band-raised"><div class="container calc-prose"><h2>Worked example</h2>' + copy.example + "</div></section>",
    '<section class="band band-paper"><div class="container calc-prose"><h2>Put it on a clear estimate</h2>' + copy.estimate + "</div></section>",
    '<section class="band band-raised"><div class="container calc-prose"><h2>FAQ</h2>' + faqHtml + "</div></section>",
    kovaBlock(slug),
    '<section class="band band-raised"><div class="container calc-prose"><h2>Other calculators</h2>' + others(slug) + "</div></section>",
    '<script type="module" src="/calculators.js"><\/script>',
  ].join("\n");
  return marketingShell({
    title: calc.title,
    description: calc.description,
    canonicalPath: "/calculators/" + slug,
    currentPath: "/calculators",
    bodyHtml,
    jsonLd: [
      orgJsonLdObject(base),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Calculators", path: "/calculators" },
        { name: calc.name, path: "/calculators/" + slug },
      ], base),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: copy.faq.map((item) => ({
          "@type": "Question",
          name: item[0],
          acceptedAnswer: { "@type": "Answer", text: item[1] },
        })),
      },
    ],
  });
}
