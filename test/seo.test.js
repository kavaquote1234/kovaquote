import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { handleRequest } from "../src/lib/handler.js";
import { closeLocalDb } from "../src/lib/db.js";
import { INDEXNOW_KEY, INDEXNOW_KEY_PATH } from "../src/lib/indexnow.js";
import { QUOTE_TEMPLATE_SLUGS } from "../src/views/marketing/quoteTemplates.js";

process.env.NODE_ENV = "test";
process.env.PGLITE_MEMORY = "1";
process.env.PUBLIC_BASE_URL = "https://kovaquote.test";

async function get(pathname) {
  const res = await handleRequest(new Request("https://kovaquote.test" + pathname));
  return { status: res.status, headers: res.headers, text: await res.text() };
}

function jsonLdBlocks(htmlText) {
  return [...htmlText.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
}

after(async () => {
  await closeLocalDb();
});

describe("Technical SEO", () => {
  test("IndexNow key file is served as plain text and other .txt paths are not", async () => {
    const key = await get(INDEXNOW_KEY_PATH);
    assert.equal(key.status, 200);
    assert.equal(key.text, INDEXNOW_KEY);
    assert.match(key.headers.get("content-type") || "", /text\/plain/);
    const other = await get("/not-the-indexnow-key.txt");
    assert.equal(other.status, 404);
  });

  test("home page has Organization, SoftwareApplication offers, and BreadcrumbList", async () => {
    const home = await get("/");
    assert.equal(home.status, 200);
    const blocks = jsonLdBlocks(home.text);
    const types = blocks.map((b) => b["@type"]);
    assert.ok(types.includes("Organization"));
    assert.ok(types.includes("BreadcrumbList"));
    const app = blocks.find((b) => b["@type"] === "SoftwareApplication");
    assert.ok(app);
    assert.deepEqual(app.offers.map((o) => o.price), ["0", "19", "149"]);
    assert.match(home.text, /<h1 id="hero-heading"/);
  });

  test("how it works has HowTo with five steps", async () => {
    const page = await get("/how-it-works");
    const howTo = jsonLdBlocks(page.text).find((b) => b["@type"] === "HowTo");
    assert.ok(howTo);
    assert.equal(howTo.step.length, 5);
  });

  test("pricing keeps FAQPage structured data", async () => {
    const page = await get("/pricing");
    assert.ok(jsonLdBlocks(page.text).some((b) => b["@type"] === "FAQPage"));
  });

  test("all ten trade quote templates render, are in the sitemap, and carry structured data", async () => {
    assert.equal(QUOTE_TEMPLATE_SLUGS.length, 10);
    const sitemap = await get("/sitemap.xml");
    const hub = await get("/quote-templates");
    assert.equal(hub.status, 200);
    for (const slug of QUOTE_TEMPLATE_SLUGS) {
      const path = "/quote-templates/" + slug;
      const page = await get(path);
      assert.equal(page.status, 200, path);
      assert.match(page.text, new RegExp('rel="canonical" href="https://kovaquote\\.test' + path + '"'), path);
      assert.match(hub.text, new RegExp('href="' + path + '"'), "hub links " + path);
      assert.ok(sitemap.text.includes("<loc>https://kovaquote.test" + path + "</loc>"), "sitemap " + path);
      assert.match(page.text, /data-copy-template/, path);
      assert.match(page.text, /Start free &mdash; no card/, path);
      assert.match(page.text, /<pre class="qt-plain"/, path);
      assert.doesNotMatch(page.text, /Colton|Volos|coltonj231/i, path);
      const types = jsonLdBlocks(page.text).map((b) => b["@type"]);
      assert.ok(types.includes("BreadcrumbList"), path);
      assert.ok(types.includes("FAQPage"), path);
    }
    const missing = await get("/quote-templates/not-a-trade");
    assert.equal(missing.status, 404);
  });

  test("industry pages are indexable with canonical and breadcrumb data", async () => {
    for (const slug of ["plumbing", "roofing", "tree-service", "flooring"]) {
      const page = await get("/industries/" + slug);
      assert.equal(page.status, 200, slug);
      assert.match(page.text, new RegExp('rel="canonical" href="https://kovaquote\\.test/industries/' + slug + '"'));
      assert.ok(jsonLdBlocks(page.text).some((b) => b["@type"] === "BreadcrumbList"));
      assert.doesNotMatch(page.text, /name="robots" content="noindex/);
    }
  });
});
