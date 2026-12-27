import { cleanText } from "./security.js";

const VENMO = /^[A-Za-z0-9_-]{3,30}$/;
const CASHAPP = /^[A-Za-z][A-Za-z0-9]{0,19}$/;
const PAYPAL_NAME = /^[A-Za-z0-9._-]{1,64}$/;
const ZELLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ZELLE_PHONE = /^\+?[0-9][0-9 ().-]{6,20}$/;

export const MAX_CUSTOM_PAYMENT_METHODS = 12;

export const PAYMENT_METHOD_TYPES = [
  "venmo",
  "cashapp",
  "paypal",
  "zelle",
  "card_link",
  "check",
  "cash",
  "bank",
  "custom",
];

export const PAYMENT_METHOD_PRESETS = [
  {
    type: "venmo",
    label: "Venmo",
    urlPlaceholder: "https://venmo.com/u/yourshop",
    qrPlaceholder: "Optional separate Venmo QR link",
    instructionsPlaceholder: "@yourshop",
    qrDefault: true,
  },
  {
    type: "cashapp",
    label: "Cash App",
    urlPlaceholder: "https://cash.app/$yourshop",
    qrPlaceholder: "Optional separate Cash App QR link",
    instructionsPlaceholder: "$yourshop",
    qrDefault: true,
  },
  {
    type: "paypal",
    label: "PayPal",
    urlPlaceholder: "https://paypal.me/yourshop",
    qrPlaceholder: "Optional separate PayPal QR link",
    instructionsPlaceholder: "paypal.me/yourshop",
    qrDefault: true,
  },
  {
    type: "zelle",
    label: "Zelle",
    urlPlaceholder: "Optional link (usually blank for Zelle)",
    qrPlaceholder: "Optional Zelle QR link",
    instructionsPlaceholder: "pay@yourshop.com or (555) 234-5678",
    qrDefault: false,
  },
  {
    type: "card_link",
    label: "Pay by Card",
    urlPlaceholder: "https://square.link/u/... or Stripe / QuickBooks link",
    qrPlaceholder: "Optional separate QR link",
    instructionsPlaceholder: "Pay online by card or Apple Pay",
    qrDefault: true,
  },
  {
    type: "check",
    label: "Check",
    urlPlaceholder: "Optional link (leave blank for text-only)",
    qrPlaceholder: "",
    instructionsPlaceholder: "Make checks payable to Your Business Name",
    qrDefault: false,
  },
  {
    type: "cash",
    label: "Cash",
    urlPlaceholder: "Optional link (leave blank for text-only)",
    qrPlaceholder: "",
    instructionsPlaceholder: "Cash accepted on site when work is finished",
    qrDefault: false,
  },
  {
    type: "bank",
    label: "Bank transfer / ACH",
    urlPlaceholder: "Optional bank payment portal link",
    qrPlaceholder: "",
    instructionsPlaceholder: "Bank transfer or ACH instructions",
    qrDefault: false,
  },
  {
    type: "custom",
    label: "Custom method",
    urlPlaceholder: "https://... (optional)",
    qrPlaceholder: "Optional separate QR link",
    instructionsPlaceholder: "Handle, email, phone, or instructions",
    qrDefault: false,
  },
];

function rejectUnsafe(value, { allowNewlines = false } = {}) {
  const raw = String(value || "");
  const controls = allowNewlines ? /[\u0000-\u0009\u000b\u000c\u000e-\u001f]/ : /[\u0000-\u001f]/;
  if (controls.test(raw) || /javascript:|data:|vbscript:/i.test(raw)) {
    throw new Error("Enter a payment name or an https link.");
  }
  return raw.trim();
}

function httpsUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Enter a full https payment link.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || !parsed.hostname) {
    throw new Error("Payment links must start with https.");
  }
  return parsed.toString();
}

export function normalizePaymentMethodUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (/[\u0000-\u001f]/.test(raw) || /javascript:|data:|vbscript:/i.test(raw)) {
    throw new Error("Payment links must start with http:// or https://.");
  }
  if (raw.length > 500) {
    throw new Error("Payment links must be 500 characters or fewer.");
  }
  let candidate = raw;
  // Auto-prepend https:// only for bare hostnames with no scheme/colon (e.g. venmo.com/u/mybiz)
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (candidate.includes(":") || !/^[^\s/]+\.[^\s]+$/.test(candidate)) {
      throw new Error("Payment links must start with http:// or https://.");
    }
    candidate = `https://${candidate}`;
  }
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error("Payment links must be valid http:// or https:// URLs.");
  }
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    parsed.username ||
    parsed.password ||
    !parsed.hostname ||
    !parsed.hostname.includes(".")
  ) {
    throw new Error("Payment links must be valid http:// or https:// URLs.");
  }
  return parsed.toString();
}

export function safePaymentHref(value) {
  try {
    return normalizePaymentMethodUrl(value);
  } catch {
    return "";
  }
}

export function normalizeVenmo(value) {
  const raw = rejectUnsafe(value).replace(/^@/, "");
  if (!raw) return "";
  if (!VENMO.test(raw)) throw new Error("Enter a Venmo username, such as yourshop.");
  return raw;
}

export function normalizeCashApp(value) {
  const raw = rejectUnsafe(value).replace(/^\$/, "");
  if (!raw) return "";
  if (!CASHAPP.test(raw)) throw new Error("Enter a Cash App $cashtag, such as $yourshop.");
  return raw;
}

export function normalizePaypal(value) {
  const raw = rejectUnsafe(value);
  if (!raw) return "";
  if (PAYPAL_NAME.test(raw)) return `https://www.paypal.com/paypalme/${raw}`;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  const url = httpsUrl(withScheme);
  const host = new URL(url).hostname.toLowerCase();
  if (host !== "paypal.me" && host !== "www.paypal.me" && host !== "paypal.com" && host !== "www.paypal.com") {
    throw new Error("Enter a PayPal.me name or a PayPal https link.");
  }
  return url;
}

export function normalizeZelle(value) {
  const raw = rejectUnsafe(value);
  if (!raw) return "";
  if (!ZELLE_EMAIL.test(raw) && !ZELLE_PHONE.test(raw)) {
    throw new Error("Enter the email or phone number customers use for Zelle.");
  }
  return raw;
}

export function normalizePayLinks(value) {
  const raw = rejectUnsafe(value, { allowNewlines: true });
  if (!raw) return [];
  const links = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (links.length > 3) throw new Error("Add up to 3 payment links.");
  return links.map((line) => httpsUrl(/^https?:\/\//i.test(line) ? line : `https://${line}`));
}

function cleanMethodId(value, index) {
  const cleaned = String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 48);
  return cleaned || `pm_${index + 1}`;
}

function parseBool(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const s = String(value).trim().toLowerCase();
  if (s === "true" || s === "1" || s === "on" || s === "yes") return true;
  if (s === "false" || s === "0" || s === "off" || s === "no") return false;
  return fallback;
}

export function normalizeCustomPaymentMethods(input) {
  let rawList = input;
  if (typeof rawList === "string") {
    const trimmed = rawList.trim();
    if (!trimmed) return [];
    try {
      rawList = JSON.parse(trimmed);
    } catch {
      throw new Error("Invalid payment methods format.");
    }
  }
  if (rawList && typeof rawList === "object" && !Array.isArray(rawList) && Array.isArray(rawList.items)) {
    rawList = rawList.items;
  }
  if (!Array.isArray(rawList)) return [];
  if (rawList.length > MAX_CUSTOM_PAYMENT_METHODS) {
    throw new Error(`Add up to ${MAX_CUSTOM_PAYMENT_METHODS} payment methods.`);
  }

  const seenIds = new Set();
  const normalized = [];
  for (let i = 0; i < rawList.length; i++) {
    const raw = rawList[i] && typeof rawList[i] === "object" ? rawList[i] : {};
    const type = PAYMENT_METHOD_TYPES.includes(String(raw.type || "").trim())
      ? String(raw.type).trim()
      : "custom";
    const label = cleanText(raw.label, 80);
    const url = normalizePaymentMethodUrl(raw.url);
    const qr_url = normalizePaymentMethodUrl(raw.qr_url);
    const instructions = cleanText(raw.instructions, 400);
    const qr_enabled = parseBool(raw.qr_enabled, false);
    const enabled = parseBool(raw.enabled, true);

    // Ignore completely blank rows
    if (!label && !url && !qr_url && !instructions) continue;
    if (!label) {
      throw new Error("Each payment method needs a label (for example, Venmo, Pay by Card, or Check).");
    }

    let id = cleanMethodId(raw.id, normalized.length);
    while (seenIds.has(id)) id = `${id}_${normalized.length + 1}`;
    seenIds.add(id);

    normalized.push({
      id,
      type,
      label,
      url,
      qr_enabled,
      qr_url,
      instructions,
      enabled,
      order: normalized.length,
    });
  }
  return normalized;
}

export function safeParseCustomPaymentMethods(value) {
  if (!value) return [];
  try {
    return normalizeCustomPaymentMethods(value);
  } catch {
    return [];
  }
}

export function legacyMethodsToItems(parsed) {
  const items = [];
  if (parsed.venmo) {
    items.push({
      id: "legacy_venmo",
      type: "venmo",
      label: "Venmo",
      url: `https://venmo.com/u/${encodeURIComponent(parsed.venmo)}`,
      qr_enabled: false,
      qr_url: "",
      instructions: `@${parsed.venmo}`,
      enabled: true,
      order: items.length,
    });
  }
  if (parsed.cashapp) {
    items.push({
      id: "legacy_cashapp",
      type: "cashapp",
      label: "Cash App",
      url: `https://cash.app/$${encodeURIComponent(parsed.cashapp)}`,
      qr_enabled: false,
      qr_url: "",
      instructions: `$${parsed.cashapp}`,
      enabled: true,
      order: items.length,
    });
  }
  if (parsed.paypal) {
    const href = safePaymentHref(parsed.paypal);
    if (href) {
      items.push({
        id: "legacy_paypal",
        type: "paypal",
        label: "PayPal",
        url: href,
        qr_enabled: false,
        qr_url: "",
        instructions: "",
        enabled: true,
        order: items.length,
      });
    }
  }
  if (parsed.zelle) {
    items.push({
      id: "legacy_zelle",
      type: "zelle",
      label: "Zelle",
      url: "",
      qr_enabled: false,
      qr_url: "",
      instructions: parsed.zelle,
      enabled: true,
      order: items.length,
    });
  }
  for (let i = 0; i < (parsed.links || []).length; i++) {
    const href = safePaymentHref(parsed.links[i]);
    if (href) {
      items.push({
        id: `legacy_link_${i + 1}`,
        type: "card_link",
        label: "Payment link",
        url: href,
        qr_enabled: false,
        qr_url: "",
        instructions: "",
        enabled: true,
        order: items.length,
      });
    }
  }
  return items;
}

export function paymentMethodsFromInput(input = {}) {
  return {
    venmo: normalizeVenmo(input.pay_venmo),
    cashapp: normalizeCashApp(input.pay_cashapp),
    paypal: normalizePaypal(input.pay_paypal),
    zelle: normalizeZelle(input.pay_zelle),
    links: normalizePayLinks(input.pay_links),
  };
}

export function paymentMethodsFromUser(user = {}) {
  return {
    venmo: user.pay_venmo || "",
    cashapp: user.pay_cashapp || "",
    paypal: user.pay_paypal || "",
    zelle: user.pay_zelle || "",
    links: Array.isArray(user.pay_links) ? user.pay_links : [],
    items: Array.isArray(user.payment_methods)
      ? user.payment_methods
      : safeParseCustomPaymentMethods(user.payment_methods),
  };
}

export function parsePaymentMethods(value) {
  const empty = { venmo: "", cashapp: "", paypal: "", zelle: "", links: [], items: [] };
  if (!value) return empty;
  if (Array.isArray(value)) {
    return { ...empty, items: safeParseCustomPaymentMethods(value) };
  }
  if (typeof value === "object") {
    return {
      venmo: String(value.venmo || ""),
      cashapp: String(value.cashapp || ""),
      paypal: String(value.paypal || ""),
      zelle: String(value.zelle || ""),
      links: Array.isArray(value.links) ? value.links.map(String) : [],
      items: Array.isArray(value.items) ? safeParseCustomPaymentMethods(value.items) : [],
    };
  }
  try {
    return parsePaymentMethods(JSON.parse(value));
  } catch {
    return empty;
  }
}

export function getEffectivePaymentItems(methods, { includeDisabled = false } = {}) {
  const parsed = parsePaymentMethods(methods);
  const source = parsed.items.length > 0 ? parsed.items : legacyMethodsToItems(parsed);
  const filtered = includeDisabled ? source : source.filter((item) => item.enabled !== false);
  return [...filtered].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function hasPaymentMethods(methods) {
  return getEffectivePaymentItems(methods).length > 0;
}

export function payLinksText(links) {
  return (links || []).join("\n");
}

export function cleanPaymentInstructions(value) {
  const cleaned = cleanText(value, 600);
  if (/(?:javascript|data|vbscript)\s*:/i.test(cleaned)) {
    throw new Error("Payment instructions cannot contain javascript:, data:, or vbscript: links.");
  }
  return cleaned;
}
