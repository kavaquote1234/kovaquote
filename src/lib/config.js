export const APP_NAME = "KovaQuote";
export const SESSION_COOKIE_NAME = "kq_session";
export const SESSION_TTL_DAYS = 14;
export const FREE_ESTIMATE_LIMIT = 5;
export const PLAN_MONTHLY_PRICE = "$19";
export const PLAN_YEARLY_PRICE = "$149";
export const PLAN_MONTHLY_PERIOD = "/month";
export const PLAN_YEARLY_PERIOD = "/year";
export const PLAN_MONTHLY_CENTS = 1900;
export const PLAN_YEARLY_CENTS = 14900;
export const STRIPE_LOOKUP_MONTHLY = "kovaquote_monthly";
export const STRIPE_LOOKUP_YEARLY = "kovaquote_yearly";
export const CANONICAL_BASE_URL = "https://kovaquote.com";
export const FREE_PLAN_SHORT = "Free for 5 estimates a month";
export const FREE_PLAN_TRY = "Free to try: 5 estimates a month";
export const PRICING_OFFER = "Free for 5 estimates a month. Unlimited: $19/month or $149/year.";
export const MAX_PASSWORD_LENGTH = 128;
export const MIN_PASSWORD_LENGTH = 8;
export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MINUTES = 15;
export const RECOVERY_MAX_FAILURES = 5;
export const RECOVERY_LOCK_MINUTES = 15;
export const MAX_BODY_BYTES = 256 * 1024;
export const CLIENT_IP_HEADER = "x-kovaquote-client-ip";

export function isHostedProduction() {
  return Boolean(process.env.CURSOR_APP_ID) || process.env.RENDER === "true";
}

export function monthlyPriceLabel() {
  return `${PLAN_MONTHLY_PRICE}${PLAN_MONTHLY_PERIOD}`;
}

export function yearlyPriceLabel() {
  return `${PLAN_YEARLY_PRICE}${PLAN_YEARLY_PERIOD}`;
}

export function loginDelayMs(failCount, locked = false) {
  if (process.env.NODE_ENV === "test") return 0;
  const count = Math.max(0, Number(failCount) || 0);
  if (count < 2 && !locked) return 0;
  const stepped = Math.min(250 * 2 ** Math.max(0, count - 1), 4000);
  return locked ? Math.max(stepped, 1500) : stepped;
}

export function configuredBaseUrl() {
  return (process.env.PUBLIC_BASE_URL || "").trim().replace(/\/$/, "");
}

export function canonicalBaseUrl() {
  return configuredBaseUrl() || CANONICAL_BASE_URL;
}

export function publicBaseUrl() {
  return canonicalBaseUrl();
}

// Customer share links use PUBLIC_BASE_URL when it is set. Otherwise the
// published page fills in the live browser address. The server never builds
// those links from the request Host header, and never points them at
// kovaquote.com until that domain is actually connected.
export function shareBaseUrl() {
  const configured = configuredBaseUrl();
  if (configured) return configured;
  if (isHostedProduction()) return "";
  const port = process.env.PORT || "3000";
  return `http://127.0.0.1:${port}`;
}

export function shareUrl(baseUrl, path) {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return baseUrl ? `${baseUrl}${cleanPath}` : cleanPath;
}

export function isDevResetVisible() {
  if (process.env.KOVAQUOTE_SHOW_RESET_LINK === "1") return true;
  if (isHostedProduction()) return false;
  return process.env.NODE_ENV !== "production";
}
