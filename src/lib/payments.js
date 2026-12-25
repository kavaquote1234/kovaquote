import { cleanText } from "./security.js";

const VENMO = /^[A-Za-z0-9_-]{3,30}$/;
const CASHAPP = /^[A-Za-z][A-Za-z0-9]{0,19}$/;
const PAYPAL_NAME = /^[A-Za-z0-9._-]{1,64}$/;
const ZELLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ZELLE_PHONE = /^\+?[0-9][0-9 ().-]{6,20}$/;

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
  };
}

export function parsePaymentMethods(value) {
  if (!value) return { venmo: "", cashapp: "", paypal: "", zelle: "", links: [] };
  if (typeof value === "object") {
    return {
      venmo: String(value.venmo || ""),
      cashapp: String(value.cashapp || ""),
      paypal: String(value.paypal || ""),
      zelle: String(value.zelle || ""),
      links: Array.isArray(value.links) ? value.links.map(String) : [],
    };
  }
  try {
    return parsePaymentMethods(JSON.parse(value));
  } catch {
    return { venmo: "", cashapp: "", paypal: "", zelle: "", links: [] };
  }
}

export function hasPaymentMethods(methods) {
  const parsed = parsePaymentMethods(methods);
  return Boolean(parsed.venmo || parsed.cashapp || parsed.paypal || parsed.zelle || parsed.links.length);
}

export function payLinksText(links) {
  return (links || []).join("\n");
}

export function cleanPaymentInstructions(value) {
  return cleanText(value, 300);
}
