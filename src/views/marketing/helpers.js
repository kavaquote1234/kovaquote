import { APP_NAME, canonicalBaseUrl } from "../../lib/config.js";
import { escapeHtml } from "../../lib/security.js";

export function screenPicture({ name, alt, eager = false, className = "" }) {
  const safeName = escapeHtml(name);
  const safeAlt = escapeHtml(alt);
  const cls = className ? ` class="${escapeHtml(className)}"` : "";
  const loadAttrs = eager
    ? 'fetchpriority="high" decoding="async"'
    : 'loading="lazy" decoding="async"';
  return `<picture>
  <source srcset="/screens/${safeName}.avif" type="image/avif">
  <source srcset="/screens/${safeName}.webp" type="image/webp">
  <img${cls} src="/screens/${safeName}.png" alt="${safeAlt}" width="1170" height="2532" ${loadAttrs}>
</picture>`;
}

export function orgJsonLdObject(base = canonicalBaseUrl()) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: APP_NAME,
    url: base,
    logo: `${base}/logo-mark.svg`,
    email: "kovaquoteapp@gmail.com",
  };
}

export function breadcrumbJsonLd(items, base = canonicalBaseUrl()) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${base}${item.path === "/" ? "/" : item.path}`,
    })),
  };
}
