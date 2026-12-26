import crypto from "node:crypto";
import { isHostedProduction } from "./config.js";
import { isHttpsRequest } from "./http.js";
import { parseCookies } from "./security.js";

export const OWNER_COOKIE_NAME = "kq_owner_session";
const OWNER_TTL_SECONDS = 7 * 86400;
const FAIL_WINDOW_MS = 15 * 60_000;
const MAX_FAILS = 5;
const MAX_BUCKETS = 5_000;

const failBuckets = new Map();

export function ownerDashboardKey() {
  return (process.env.OWNER_DASHBOARD_KEY || "").trim();
}

export function isOwnerConfigured() {
  return ownerDashboardKey().length >= 16;
}

export function ownerHeaders(extra = {}) {
  return {
    "x-robots-tag": "noindex, nofollow, noarchive",
    "cache-control": "no-store",
    ...extra,
  };
}

function signingSecret() {
  const key = ownerDashboardKey();
  const extra = (process.env.OWNER_SESSION_SECRET || "kovaquote-owner-cookie-v1").trim();
  return crypto.createHash("sha256").update(`kq-owner:${key}:${extra}`).digest();
}

export function verifyOwnerPasscode(candidate) {
  const expected = ownerDashboardKey();
  if (!expected || typeof candidate !== "string") return false;
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const a = crypto.createHash("sha256").update(trimmed).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  const sameHash = crypto.timingSafeEqual(a, b);
  return sameHash && trimmed.length === expected.length;
}

export function createOwnerSessionToken() {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    v: 1,
    iat: now,
    exp: now + OWNER_TTL_SECONDS,
    n: crypto.randomBytes(12).toString("base64url"),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOwnerSessionToken(token) {
  if (!isOwnerConfigured() || typeof token !== "string") return false;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot === token.length - 1) return false;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!encoded || !sig || sig.length > 128) return false;
  const expectedSig = crypto.createHmac("sha256", signingSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    if (!parsed || parsed.v !== 1 || typeof parsed.exp !== "number") return false;
    return parsed.exp > now;
  } catch {
    return false;
  }
}

export function isOwnerAuthenticated(request) {
  if (!isOwnerConfigured()) return false;
  const cookies = parseCookies(request.headers.get("cookie") || "");
  const token = cookies[OWNER_COOKIE_NAME] || "";
  return verifyOwnerSessionToken(token);
}

export function ownerSessionCookie(token, request, maxAgeSeconds = OWNER_TTL_SECONDS) {
  const parts = [
    `${OWNER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(request) || isHostedProduction()) parts.push("Secure");
  return parts.join("; ");
}

function pruneFailBuckets(now) {
  if (failBuckets.size < MAX_BUCKETS) return;
  for (const [k, v] of failBuckets) {
    if (v.resetAt <= now) failBuckets.delete(k);
  }
  while (failBuckets.size >= MAX_BUCKETS) {
    const oldest = failBuckets.keys().next().value;
    if (oldest === undefined) break;
    failBuckets.delete(oldest);
  }
}

export function checkOwnerLoginLock(ip, now = Date.now()) {
  const key = ip || "anon";
  const entry = failBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (entry) failBuckets.delete(key);
    return { blocked: false, retryAfterSeconds: 0, failCount: 0 };
  }
  if (entry.count >= MAX_FAILS) {
    return {
      blocked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
      failCount: entry.count,
    };
  }
  return { blocked: false, retryAfterSeconds: 0, failCount: entry.count };
}

export function recordOwnerLoginFailure(ip, now = Date.now()) {
  pruneFailBuckets(now);
  const key = ip || "anon";
  let entry = failBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + FAIL_WINDOW_MS };
    failBuckets.set(key, entry);
  }
  entry.count += 1;
  return {
    blocked: entry.count >= MAX_FAILS,
    retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    failCount: entry.count,
  };
}

export function clearOwnerLoginFailures(ip) {
  failBuckets.delete(ip || "anon");
}

export function resetOwnerLoginRateLimits() {
  failBuckets.clear();
}
