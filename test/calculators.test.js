import { describe, it, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";

import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb } from "../src/lib/db.js";
import {
  computeCalculator,
  buildGeneratorDraft,
  isOwnerDraft,
  parseField,
} from "../public/calculator-math.js";
import { isInternalUtm, seoStepFromPath, internalStepFromParams } from "../src/lib/accountFilter.js";

function lineTotal(lines) {
  return Math.round(lines.reduce((sum, item) => sum + Number(item.qty) * Number(item.price), 0) * 100) / 100;
}

async function get(path) {
  const res = await handleRequest(new Request("http://kovaquote.test" + path, { headers: { host: "kovaquote.test" } }));
  return { status: res.status, headers: res.headers, text: await res.text() };
}

describe("pricing calculators", () => {
  after(async () => { await closeLocalDb(); });

  it("prices the pressure washing worked examples", () => {
    const main = computeCalculator("pressure-washing", {
      "pw-driveway-area": 800, "pw-driveway-rate": 0.2,
      "pw-walks-area": 200, "pw-walks-rate": 0.25,
      "pw-siding-area": 1500, "pw-siding-rate": 0.15,
      "pw-stain-qty": 1, "pw-stain-price": 50,
      "pw-minimum": 400,
    });
    assert.equal(main.finalPrice, 485);
    assert.deepEqual(main.lines, [
      { description: "Driveway", qty: "800", unit: "sq ft", price: "0.20" },
      { description: "Walkways, patio, and porch", qty: "200", unit: "sq ft", price: "0.25" },
      { description: "House wash, siding", qty: "1500", unit: "sq ft", price: "0.15" },
      { description: "Oil or rust stain treatment", qty: "1", unit: "area", price: "50.00" },
    ]);
    assert.equal(lineTotal(main.lines), 485);

    const min = computeCalculator("pressure-washing", {
      "pw-driveway-area": 600, "pw-driveway-rate": 0.2,
      "pw-walks-area": 100, "pw-walks-rate": 0.25,
      "pw-minimum": 200,
    });
    assert.equal(min.calculated, 145);
    assert.equal(min.adjustment, 55);
    assert.equal(min.finalPrice, 200);
    assert.equal(min.lines.at(-1).price, "55.00");
    assert.equal(lineTotal(min.lines), 200);
  });

  it("prices the house cleaning worked examples", () => {
    const main = computeCalculator("house-cleaning", {
      "hc-type": "Standard clean", "hc-hours": 3, "hc-cleaners": 1, "hc-labor-rate": 25,
      "hc-overhead-rate": 8, "hc-supplies": 10, "hc-visits": 1, "hc-oven-qty": 1, "hc-oven-price": 30,
    });
    assert.equal(main.finalPrice, 139);
    assert.deepEqual(main.lines.map((l) => l.description), ["Standard clean, labor", "Overhead", "Supplies and travel", "Inside oven"]);
    assert.equal(lineTotal(main.lines), 139);

    const min = computeCalculator("house-cleaning", {
      "hc-type": "Standard clean", "hc-hours": 2, "hc-cleaners": 1, "hc-labor-rate": 25, "hc-visits": 4, "hc-minimum": 120,
    });
    assert.equal(min.finalPrice, 480);
    assert.deepEqual(min.lines, [
      { description: "Standard clean (minimum charge per visit)", qty: "4", unit: "visits", price: "120.00" },
    ]);
  });

  it("prices the lawn care worked example", () => {
    const main = computeCalculator("lawn-care", {
      "lc-mow-visits": 4, "lc-mow-price": 40, "lc-edge-qty": 4, "lc-edge-price": 10,
      "lc-leaf-qty": 1, "lc-leaf-price": 75, "lc-minimum": 150,
    });
    assert.equal(main.finalPrice, 275);
    assert.equal(main.trade, "landscaping");
    assert.equal(lineTotal(main.lines), 275);
  });

  it("prices painting and keeps the generator total equal in both margin modes", () => {
    const spread = computeCalculator("painting", {
      "pt-prep-hours": 4, "pt-paint-hours": 10, "pt-labor-rate": 35,
      "pt-overhead-rate": 10, "pt-materials": 180, "pt-margin": 10,
    });
    assert.equal(spread.finalPrice, 891);
    assert.deepEqual(spread.lines, [
      { description: "Prep labor", qty: "4", unit: "hrs", price: "40.79" },
      { description: "Painting labor", qty: "10", unit: "hrs", price: "40.79" },
      { description: "Overhead", qty: "14", unit: "hrs", price: "10.00" },
      { description: "Paint and materials", qty: "1", unit: "lot", price: "180.00" },
      { description: "Labor adjustment", qty: "1", unit: "lot", price: "-0.06" },
    ]);
    assert.equal(lineTotal(spread.lines), 891);

    const separate = computeCalculator("painting", {
      "pt-prep-hours": 4, "pt-paint-hours": 10, "pt-labor-rate": 35,
      "pt-overhead-rate": 10, "pt-materials": 180, "pt-margin": 10, "pt-margin-separate": true,
    });
    assert.equal(separate.finalPrice, 891);
    assert.equal(separate.lines.at(-1).description, "Margin");
    assert.equal(separate.lines.at(-1).price, "81.00");
    assert.equal(lineTotal(separate.lines), 891);
  });

  it("prices handyman flat and hourly examples", () => {
    const flat = computeCalculator("handyman", {
      "hm-mode": "flat", "hm-trip": 45, "hm-materials": 25,
      tasks: [
        { name: "Drywall patch and paint", qty: 1, price: 85 },
        { name: "Door adjustment", qty: 1, price: 40 },
        { name: "TV mounting", qty: 1, price: 90 },
      ],
    });
    assert.equal(flat.finalPrice, 285);
    assert.equal(lineTotal(flat.lines), 285);

    const hourly = computeCalculator("handyman", {
      "hm-mode": "hourly", "hm-hours": 1.5, "hm-hourly-rate": 60, "hm-trip": 45, "hm-minimum": 150,
    });
    assert.equal(hourly.finalPrice, 150);
    assert.equal(hourly.adjustment, 15);
    assert.equal(lineTotal(hourly.lines), 150);
  });

  it("prices the window cleaning worked example", () => {
    const main = computeCalculator("window-cleaning", {
      "wc-unit": "panes", "wc-exterior-count": 30, "wc-exterior-rate": 4,
      "wc-interior-count": 30, "wc-interior-rate": 3,
      "wc-screens-qty": 10, "wc-screens-price": 2, "wc-minimum": 150,
    });
    assert.equal(main.finalPrice, 230);
    assert.equal(main.trade, "cleaning");
    assert.equal(lineTotal(main.lines), 230);
    const draft = buildGeneratorDraft(main, null);
    assert.equal(draft.trade, "cleaning");
    assert.equal(draft.sample, false);
    assert.match(draft.notIncluded, /hard water stain removal/);
  });

  it("parses typed money and rejects bad input", () => {
    assert.equal(parseField("$1,200.50", "money").value, 1200.5);
    assert.equal(parseField("-2", "money").error, "Enter 0 or more.");
    assert.equal(parseField("abc", "decimal").error, "Enter a number.");
    assert.equal(parseField("1.5", "whole").error, "Enter a whole number.");
    assert.equal(parseField("1.2345", "decimal").error, "Use up to 3 decimal places.");
    assert.equal(isOwnerDraft({ v: 1, sample: false, items: [{ description: "Mine", price: "10.00" }] }), true);
    assert.equal(isOwnerDraft({ v: 1, sample: true, items: [{ description: "Sample", price: "10.00" }] }), false);
  });

  it("serves the hub and six calculators and lists them", async () => {
    const hub = await get("/calculators");
    assert.equal(hub.status, 200);
    assert.match(hub.text, /Free Pricing Calculators/);
    assert.match(hub.text, /rel="canonical" href="https:\/\/kovaquote\.com\/calculators"/);
    const paths = [
      "/calculators/pressure-washing",
      "/calculators/house-cleaning",
      "/calculators/lawn-care",
      "/calculators/painting",
      "/calculators/handyman",
      "/calculators/window-cleaning",
    ];
    for (const path of paths) {
      const page = await get(path);
      assert.equal(page.status, 200, path);
      assert.match(page.text, /Add more/);
      assert.match(page.text, /Turn this into a quote/);
      assert.match(page.text, /example inputs/);
      assert.match(page.text, /Free for 5 estimates a month, no card\. Unlimited: \$19\/month or \$149\/year\./);
      assert.match(page.text, /src="\/calculators\.js"/);
      assert.doesNotMatch(page.text, /<script(?![^>]*src=)(?![^>]*application\/ld\+json)/);
      assert.doesNotMatch(page.text, /Volos|Colton/);
    }
    const missing = await get("/calculators/not-a-trade");
    assert.equal(missing.status, 404);
    const sitemap = await get("/sitemap.xml");
    for (const path of ["/calculators", ...paths]) assert.match(sitemap.text, new RegExp(path.replace(/\//g, "\\/")));
    const robots = await get("/robots.txt");
    for (const path of ["/calculators", ...paths]) assert.match(robots.text, new RegExp("Allow: " + path.replace(/\//g, "\\/") + "(?:\\n|$)"));
    const js = await get("/calculators.js");
    assert.equal(js.status, 200);
    const math = await get("/calculator-math.js");
    assert.equal(math.status, 200);
  });

  it("links calculators from matching guides and templates", async () => {
    const guide = await get("/guides/how-to-price-pressure-washing-jobs");
    assert.match(guide.text, /\/calculators\/pressure-washing/);
    const lawn = await get("/templates/lawn-care-invoice");
    assert.match(lawn.text, /\/calculators\/lawn-care/);
    const guides = await get("/guides");
    assert.match(guides.text, /href="\/calculators"/);
    const templates = await get("/templates");
    assert.match(templates.text, /href="\/calculators"/);
  });

  it("treats calculator utm as an internal step", () => {
    assert.equal(isInternalUtm("site", "calculator"), true);
    assert.equal(internalStepFromParams({ utmSource: "site", utmMedium: "calculator", utmCampaign: "lawn-care" }), "calculator");
    assert.equal(seoStepFromPath("/calculators/painting"), "calculators:painting");
    assert.equal(seoStepFromPath("/calculators"), "calculators");
  });
});
