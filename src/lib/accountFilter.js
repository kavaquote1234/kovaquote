/**
 * Shared helpers for excluding internal/test accounts from analytics & owner metrics
 * and distinguishing original external acquisition sources from internal site links.
 */

const TEST_DOMAINS = ["example.com", "kovaquote.com", "mail.grokbot.com"];

export function isTestEmail(email) {
  const raw = String(email || "").trim().toLowerCase();
  const at = raw.lastIndexOf("@");
  if (at < 0) return false;
  const domain = raw.slice(at + 1);
  if (!domain) return false;
  if (domain === "invalid" || domain.endsWith(".invalid")) return true;
  for (const d of TEST_DOMAINS) {
    if (domain === d || domain.endsWith("." + d)) return true;
  }
  return false;
}

export function isExcludedUser(user) {
  if (!user) return false;
  return Boolean(user.is_internal || isTestEmail(user.email));
}

export function realUserWhereSql(alias = "") {
  const a = alias ? (alias.endsWith(".") ? alias : alias + ".") : "";
  return [
    `COALESCE(${a}is_internal, FALSE) = FALSE`,
    `lower(${a}email) NOT LIKE '%.invalid'`,
    `lower(${a}email) NOT LIKE '%@example.com'`,
    `lower(${a}email) NOT LIKE '%.example.com'`,
    `lower(${a}email) NOT LIKE '%@kovaquote.com'`,
    `lower(${a}email) NOT LIKE '%.kovaquote.com'`,
    `lower(${a}email) NOT LIKE '%@mail.grokbot.com'`,
    `lower(${a}email) NOT LIKE '%.mail.grokbot.com'`,
  ].join(" AND ");
}

export function excludedUserWhereSql(alias = "") {
  return `NOT (${realUserWhereSql(alias)})`;
}

export function isInternalUtm(utmSource, utmMedium = "") {
  const src = String(utmSource || "").trim().toLowerCase();
  const med = String(utmMedium || "").trim().toLowerCase();
  if (!src) return false;
  // Shared quote/invoice footer is a real acquisition channel (customer of a KovaQuote user).
  if (src === "product") return false;
  if (src === "site" || src === "internal") return true;
  if (src === "seo" && (!med || med === "content")) return true;
  return false;
}

export function isInternalHost(hostname) {
  const host = String(hostname || "").trim().toLowerCase().replace(/^www\./, "");
  if (!host) return true;
  return (
    host === "kovaquote.com" ||
    host.endsWith(".kovaquote.com") ||
    host === "kovaquote.apps.grok.bot" ||
    host === "localhost" ||
    host === "127.0.0.1"
  );
}

export function seoStepFromPath(pathname) {
  const p = String(pathname || "").split("?")[0].split("#")[0].replace(/\/+$/, "");
  if (!p) return "";
  const m = p.match(/^\/(guides|templates|compare|industries|quote-templates|calculators)\/([a-z0-9-]+)$/i);
  if (m) return `${m[1].toLowerCase()}:${m[2].toLowerCase()}`;
  if (p === "/guides" || p === "/templates" || p === "/quote-templates" || p === "/calculators" || p === "/switch") {
    return p.slice(1);
  }
  return "";
}

export function internalStepFromParams({ utmSource = "", utmMedium = "", utmCampaign = "", from = "", path = "" } = {}) {
  const src = String(utmSource || "").trim().toLowerCase();
  const med = String(utmMedium || "").trim().toLowerCase();
  const camp = String(utmCampaign || "").trim().toLowerCase().replace(/[^a-z0-9._:-]/g, "").slice(0, 80);
  const fr = String(from || "").trim().toLowerCase().replace(/[^a-z0-9._:-]/g, "").slice(0, 40);

  if (src === "site" && med) return med;
  if (src === "site") return fr || "site";
  if (src === "seo" && (!med || med === "content")) return camp ? `seo:${camp}` : "seo";
  if (src === "internal") return camp || med || "internal";
  if (fr === "generator") return "generator";
  if (path && String(path).startsWith("/free-quote-generator")) return "generator";
  return seoStepFromPath(path);
}

export function mergeInternalSteps(existingList, newStep) {
  const out = [];
  const seen = new Set();
  const add = (item) => {
    const clean = String(item || "").trim().toLowerCase().replace(/[^a-z0-9._:-]/g, "").slice(0, 90);
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push(clean);
  };
  if (Array.isArray(existingList)) {
    for (const item of existingList) add(item);
  }
  if (newStep) add(newStep);
  return out.slice(0, 12);
}

export function classifyOriginalSource({ utm_source = "", utm_medium = "", utm_campaign = "", referrer_host = "" } = {}) {
  const src = String(utm_source || "").trim().toLowerCase();
  const med = String(utm_medium || "").trim().toLowerCase();
  const ref = String(referrer_host || "").trim().toLowerCase().replace(/^www\./, "");

  if (src && !isInternalUtm(src, med)) {
    if (src === "product" && med === "quote_footer") return "product / quote_footer";
    return med ? `${src} / ${med}` : src;
  }
  if (ref && !isInternalHost(ref)) {
    if (/google\.|bing\.|duckduckgo\.|search\.yahoo\.|ecosia\.|yandex\.|baidu\.|search\.brave\./i.test(ref)) {
      return `search / ${ref}`;
    }
    return `referral / ${ref}`;
  }
  return "direct";
}
