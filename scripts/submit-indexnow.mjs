#!/usr/bin/env node
// Submit every URL in the live sitemap to IndexNow (Bing, Yandex, Seznam, Naver and others).
// Run after a deploy:  node scripts/submit-indexnow.mjs
// Options:
//   --dry-run            print the payload without sending it
//   --base <url>         site base URL (default https://kovaquote.com)
//   --sitemap <url>      sitemap URL (default <base>/sitemap.xml)
import { INDEXNOW_KEY, INDEXNOW_ENDPOINT } from "../src/lib/indexnow.js";

const args = process.argv.slice(2);
function argValue(flag, fallback) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

const base = argValue("--base", process.env.INDEXNOW_BASE_URL || "https://kovaquote.com").replace(/\/$/, "");
const sitemapUrl = argValue("--sitemap", base + "/sitemap.xml");
const dryRun = args.includes("--dry-run");

function decodeXml(s) {
  return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

async function main() {
  // The IndexNow host is the canonical host listed in the sitemap (kovaquote.com),
  // so a dry run against a local server still validates the real URL list.
  const keyLocation = base + "/" + INDEXNOW_KEY + ".txt";

  const keyRes = await fetch(keyLocation, { headers: { "user-agent": "KovaQuoteQA/1.0", "x-kovaquote-qa": "1" } });
  const keyBody = (await keyRes.text()).trim();
  if (!keyRes.ok || keyBody !== INDEXNOW_KEY) {
    throw new Error("IndexNow key file check failed at " + keyLocation + " (status " + keyRes.status + "). Deploy the key route first.");
  }

  const smRes = await fetch(sitemapUrl, { headers: { "user-agent": "KovaQuoteQA/1.0", "x-kovaquote-qa": "1" } });
  if (!smRes.ok) throw new Error("Could not fetch sitemap " + sitemapUrl + " (status " + smRes.status + ")");
  const xml = await smRes.text();
  const allLocs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decodeXml(m[1]));
  const hosts = [...new Set(allLocs.map((u) => { try { return new URL(u).host; } catch { return ""; } }).filter(Boolean))];
  if (hosts.length !== 1) throw new Error("Expected one host in " + sitemapUrl + ", found: " + (hosts.join(", ") || "none"));
  const host = hosts[0];
  const urlList = [...new Set(allLocs.filter((u) => { try { return new URL(u).host === host; } catch { return false; } }))];
  if (!urlList.length) throw new Error("No URLs found in " + sitemapUrl);
  const canonicalKeyLocation = "https://" + host + "/" + INDEXNOW_KEY + ".txt";

  const payload = { host, key: INDEXNOW_KEY, keyLocation: canonicalKeyLocation, urlList };

  if (dryRun) {
    console.log(JSON.stringify(payload, null, 2));
    console.log("Dry run: " + urlList.length + " URLs, nothing submitted.");
    return;
  }

  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  console.log("IndexNow response: HTTP " + res.status + (text ? " " + text.trim() : ""));
  console.log("Submitted " + urlList.length + " URLs for " + host + ".");
  // 200 = accepted, 202 = accepted but key validation pending.
  if (res.status !== 200 && res.status !== 202) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
