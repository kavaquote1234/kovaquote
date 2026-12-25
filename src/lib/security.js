import crypto from "node:crypto";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "./config.js";

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string" || typeof password !== "string") return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexKey] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexKey, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

// Precomputed once at module load so dummyPasswordCheck performs exactly one
// scrypt derivation — matching verifyPassword timing and preventing a 2x
// timing side-channel / CPU amplification on non-existent accounts.
const DUMMY_PASSWORD_HASH = hashPassword("kovaquote-dummy-password");

export function safeEqualStrings(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function generateShareToken() {
  return crypto.randomBytes(24).toString("base64url");
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRecoveryCode() {
  const bytes = crypto.randomBytes(20);
  let raw = "";
  for (let i = 0; i < 20; i++) raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  return `${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10, 15)}-${raw.slice(15, 20)}`;
}

export function normalizeRecoveryCode(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function hashRecoveryCode(code) {
  return hashPassword(normalizeRecoveryCode(code));
}

export function verifyRecoveryCode(code, storedHash) {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length !== 20) {
    dummyPasswordCheck("recovery-dummy-code");
    return false;
  }
  if (!storedHash) {
    dummyPasswordCheck(normalized);
    return false;
  }
  return verifyPassword(normalized, storedHash);
}

export function hashSessionToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function csvCell(value) {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (/^[\s\x00-\x1f]*[=+\-@]/.test(str) || /^[\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function asPlainText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  const err = new Error("Please send text in a plain text format.");
  err.statusCode = 400;
  throw err;
}

export function cleanText(value, maxLen = 200) {
  const str = asPlainText(value).replace(/\r\n/g, "\n").trim();
  if (str.length > maxLen) return str.slice(0, maxLen);
  return str;
}

export function validateEmail(email) {
  const cleaned = cleanText(email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    throw new Error("Please enter a valid email address.");
  }
  return cleaned;
}

export function validatePassword(password, { required = true } = {}) {
  if (password === null || password === undefined || password === "") {
    if (!required) return "";
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (typeof password !== "string") {
    throw new Error("Please send the password as plain text.");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new Error(`Password must be at most ${MAX_PASSWORD_LENGTH} characters.`);
  }
  return password;
}

export function parseCookies(cookieHeader) {
  const map = Object.create(null);
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        map[k] = decodeURIComponent(v);
      } catch {
        map[k] = v;
      }
    }
  }
  return map;
}

export function dummyPasswordCheck(password) {
  const sample = typeof password === "string" ? password.slice(0, MAX_PASSWORD_LENGTH) : "invalid-password";
  verifyPassword(sample, DUMMY_PASSWORD_HASH);
}
