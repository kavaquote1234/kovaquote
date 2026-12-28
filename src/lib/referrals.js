import crypto from "node:crypto";
import { sql } from "./db.js";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const CODE_RE = /^[a-z0-9]{6,16}$/;

export function normalizeReferralCode(value) {
  const code = String(value || "").trim().toLowerCase();
  return CODE_RE.test(code) ? code : "";
}

export function referralUrl(code) {
  return `https://kovaquote.com/?ref=${encodeURIComponent(code)}&utm_source=referral`;
}

function randomCode() {
  const bytes = crypto.randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

export function readCookie(request, name) {
  const header = request?.headers?.get("cookie") || "";
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(name + "=")) {
      try {
        return decodeURIComponent(trimmed.slice(name.length + 1));
      } catch {
        return "";
      }
    }
  }
  return "";
}

export function referralCodeFromRequest(request, url, body = {}) {
  const cookieRef = normalizeReferralCode(readCookie(request, "kq_ref"));
  if (cookieRef) return cookieRef;
  const bodyRef = normalizeReferralCode(body.ref);
  if (bodyRef) return bodyRef;
  return normalizeReferralCode(url?.searchParams?.get("ref"));
}

export async function ensureReferralCode(userId) {
  const id = Number(userId);
  if (!id) return "";
  const existing = await sql("SELECT referral_code FROM users WHERE id = $1", [id]);
  if (existing[0]?.referral_code) return existing[0].referral_code;
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode();
    try {
      const rows = await sql(
        "UPDATE users SET referral_code = $1 WHERE id = $2 AND (referral_code IS NULL OR referral_code = '') RETURNING referral_code",
        [code, id],
      );
      if (rows[0]?.referral_code) return rows[0].referral_code;
      const again = await sql("SELECT referral_code FROM users WHERE id = $1", [id]);
      if (again[0]?.referral_code) return again[0].referral_code;
    } catch {
      // Unique collision; try another code.
    }
  }
  return "";
}

export async function backfillReferralCodes() {
  const missing = await sql("SELECT id FROM users WHERE referral_code IS NULL OR referral_code = ''");
  for (const row of missing) await ensureReferralCode(row.id);
  return missing.length;
}

export async function resolveReferrer(code, { email = "" } = {}) {
  const clean = normalizeReferralCode(code);
  if (!clean) return null;
  const rows = await sql("SELECT id, email FROM users WHERE referral_code = $1", [clean]);
  const referrer = rows[0];
  if (!referrer) return null;
  const signupEmail = String(email || "").trim().toLowerCase();
  if (signupEmail && String(referrer.email || "").trim().toLowerCase() === signupEmail) return null;
  return Number(referrer.id);
}

export async function attachReferral(userId, code, email) {
  const id = Number(userId);
  if (!id) return null;
  const current = await sql("SELECT referred_by FROM users WHERE id = $1", [id]);
  if (!current[0] || current[0].referred_by) return current[0]?.referred_by || null;
  const referrerId = await resolveReferrer(code, { email });
  if (!referrerId || referrerId === id) return null;
  await sql("UPDATE users SET referred_by = $1 WHERE id = $2 AND referred_by IS NULL", [referrerId, id]);
  return referrerId;
}

export function referralCookie(code, request) {
  const clean = normalizeReferralCode(code);
  if (!clean) return "";
  const secure = request?.headers?.get("x-forwarded-proto") === "https" ? "; Secure" : "";
  return `kq_ref=${encodeURIComponent(clean)}; Path=/; Max-Age=7776000; SameSite=Lax${secure}`;
}

export function generatorDraftCookie(raw, request) {
  const text = String(raw || "");
  if (!text) return "";
  const encoded = encodeURIComponent(text);
  if (encoded.length > 3500) return "";
  try {
    const parsed = JSON.parse(text);
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.items)) return "";
  } catch {
    return "";
  }
  const secure = request?.headers?.get("x-forwarded-proto") === "https" || String(request?.url || "").startsWith("https:") ? "; Secure" : "";
  return `kq_generator_draft=${encoded}; Path=/; Max-Age=86400; SameSite=Lax${secure}`;
}
