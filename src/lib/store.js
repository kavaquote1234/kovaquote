import { createHash } from "node:crypto";
import {
  FREE_ESTIMATE_LIMIT,
  LOGIN_LOCK_MINUTES,
  LOGIN_MAX_FAILURES,
  PLAN_MONTHLY_PRICE,
  PLAN_YEARLY_PRICE,
  SESSION_TTL_DAYS,
} from "./config.js";
import { expiryTimeZone, monthStartIso, normalizeTimeZone, validUntilHasPassed } from "./dates.js";
import {
  cleanPaymentInstructions,
  normalizeCustomPaymentMethods,
  parsePaymentMethods,
  paymentMethodsFromInput,
  paymentMethodsFromUser,
  safeParseCustomPaymentMethods,
} from "./payments.js";
import { messageSettingsFromForm, parseMessageSettings } from "./messages.js";
import {
  DEFAULT_ACKNOWLEDGMENT_TEXT,
  computeEstimateDiff,
  parseBoolFlag,
  validateSignatureDataUri,
} from "./revisions.js";
import { sql, withTransaction } from "./db.js";
import {
  computeDocumentTotals,
  parseDepositToCents,
  parseMoneyToCents,
  parseQtyToThousandths,
  parseTaxPercentToBps,
} from "./money.js";
import {
  cleanText,
  dummyPasswordCheck,
  generateRecoveryCode,
  generateSessionToken,
  generateShareToken,
  hashPassword,
  hashRecoveryCode,
  hashSessionToken,
  validateEmail,
  validatePassword,
  verifyPassword,
  verifyRecoveryCode,
} from "./security.js";

function nowIso() {
  return new Date().toISOString();
}

function asIso(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function asInt(value) {
  return Number(value);
}

function asBool(value) {
  return value === true || value === "t" || value === "true" || value === 1 || value === "1";
}

function safeJsonArray(value) {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeJsonObject(value, fallback = null) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (!value || typeof value !== "string") return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

const USER_COLUMNS =
  "id, email, business_name, business_phone, message_settings, payment_instructions, pay_venmo, pay_cashapp, pay_paypal, pay_zelle, pay_links, payment_methods, esignature_default, next_doc_number, plan, timezone, timezone_confirmed, stripe_customer_id, stripe_subscription_id, utm_source, utm_medium, utm_campaign, referrer_host, created_at";

function publicUser(row) {
  if (!row) return null;
  return {
    id: asInt(row.id),
    email: row.email,
    business_name: row.business_name,
    business_phone: row.business_phone || "",
    message_settings: parseMessageSettings(row.message_settings),
    payment_instructions: row.payment_instructions,
    pay_venmo: row.pay_venmo || "",
    pay_cashapp: row.pay_cashapp || "",
    pay_paypal: row.pay_paypal || "",
    pay_zelle: row.pay_zelle || "",
    pay_links: parsePaymentMethods({ links: safeJsonArray(row.pay_links) }).links,
    payment_methods: safeParseCustomPaymentMethods(row.payment_methods),
    esignature_default: row.esignature_default === undefined || row.esignature_default === null ? true : asBool(row.esignature_default),
    next_doc_number: asInt(row.next_doc_number),
    plan: row.plan || "free",
    timezone: row.timezone || "",
    timezone_confirmed: asBool(row.timezone_confirmed),
    stripe_customer_id: row.stripe_customer_id || "",
    stripe_subscription_id: row.stripe_subscription_id || "",
    utm_source: row.utm_source || "",
    utm_medium: row.utm_medium || "",
    utm_campaign: row.utm_campaign || "",
    referrer_host: row.referrer_host || "",
    created_at: asIso(row.created_at),
  };
}

function mapEstimate(row) {
  if (!row) return null;
  return {
    ...row,
    id: asInt(row.id),
    owner_id: row.owner_id == null ? undefined : asInt(row.owner_id),
    doc_number: asInt(row.doc_number),
    subtotal_cents: asInt(row.subtotal_cents),
    tax_rate_bps: asInt(row.tax_rate_bps),
    tax_cents: asInt(row.tax_cents),
    total_cents: asInt(row.total_cents),
    deposit_cents: row.deposit_cents == null || row.deposit_cents === "" ? null : asInt(row.deposit_cents),
    changed_after_approval: asBool(row.changed_after_approval),
    revision: row.revision == null ? 1 : Math.max(1, asInt(row.revision)),
    esignature_enabled: row.esignature_enabled === undefined || row.esignature_enabled === null ? true : asBool(row.esignature_enabled),
    pending_diff: safeJsonObject(row.pending_diff_json, null),
    invoice_id: row.invoice_id == null ? null : asInt(row.invoice_id),
    created_at: asIso(row.created_at),
    updated_at: asIso(row.updated_at),
    sent_at: asIso(row.sent_at),
    approved_at: asIso(row.approved_at),
    change_requested_at: asIso(row.change_requested_at),
    declined_at: asIso(row.declined_at),
  };
}

function mapInvoice(row) {
  if (!row) return null;
  return {
    ...row,
    id: asInt(row.id),
    owner_id: row.owner_id == null ? undefined : asInt(row.owner_id),
    estimate_id: row.estimate_id == null ? null : asInt(row.estimate_id),
    doc_number: asInt(row.doc_number),
    source_estimate_number: row.source_estimate_number == null ? null : asInt(row.source_estimate_number),
    subtotal_cents: asInt(row.subtotal_cents),
    tax_rate_bps: asInt(row.tax_rate_bps),
    tax_cents: asInt(row.tax_cents),
    total_cents: asInt(row.total_cents),
    deposit_cents: row.deposit_cents == null || row.deposit_cents === "" ? null : asInt(row.deposit_cents),
    payment_methods: parsePaymentMethods(row.payment_methods_json),
    created_at: asIso(row.created_at),
    updated_at: asIso(row.updated_at),
    sent_at: asIso(row.sent_at),
    paid_at: asIso(row.paid_at),
    reminded_at: asIso(row.reminded_at),
    status: row.status === "paid" && row.paid_at ? "paid" : "unpaid",
  };
}

function asDepositCents(value, totalCents) {
  const cents = parseDepositToCents(value);
  if (cents == null) return null;
  if (cents > totalCents) {
    const err = new Error("Deposit cannot be more than the total.");
    err.statusCode = 400;
    throw err;
  }
  return cents;
}

function snapshotFromEstimate(est) {
  return {
    customer_name: est.customer_name || "",
    job_title: est.job_title || "",
    // Only present when set, so approvals recorded before job sites existed still match.
    ...(est.job_site ? { job_site: est.job_site } : {}),
    not_included: est.not_included || "",
    valid_until: est.valid_until || "",
    deposit_cents: est.deposit_cents ?? null,
    subtotal_cents: est.subtotal_cents,
    tax_rate_bps: est.tax_rate_bps,
    tax_cents: est.tax_cents,
    total_cents: est.total_cents,
    items: (est.items || []).map((it) => ({
      description: it.description,
      qty_thousandths: it.qty_thousandths,
      unit: it.unit || "",
      unit_price_cents: it.unit_price_cents,
      line_total_cents: it.line_total_cents,
    })),
  };
}

export function estimateContentVersion(est) {
  return createHash("sha256").update(JSON.stringify(snapshotFromEstimate(est))).digest("hex");
}

function snapshotsMatch(estimate, snapshot) {
  return JSON.stringify(snapshotFromEstimate(estimate)) === JSON.stringify(snapshotFromEstimate(snapshot || {}));
}

export function invoiceBalanceCents(inv) {
  const total = Number(inv?.total_cents) || 0;
  const deposit = Number(inv?.deposit_cents) || 0;
  return Math.max(0, total - deposit);
}

function readContentVersion(value) {
  if (value == null || value === "") return "";
  if (typeof value !== "string") {
    const err = new Error("Please send text in a plain text format.");
    err.statusCode = 400;
    throw err;
  }
  return value.trim();
}

function mapApprovalRecord(row) {
  if (!row) return null;
  let snapshot = {};
  try {
    snapshot = JSON.parse(row.snapshot_json || "{}");
  } catch {
    snapshot = {};
  }
  return {
    id: asInt(row.id),
    estimate_id: asInt(row.estimate_id),
    owner_id: row.owner_id == null ? undefined : asInt(row.owner_id),
    approver_name: row.approver_name,
    signer_name: row.approver_name,
    approved_at: asIso(row.approved_at),
    timezone: row.timezone || "UTC",
    revision: row.revision == null ? 1 : Math.max(1, asInt(row.revision)),
    approval_type: row.approval_type === "change_order" ? "change_order" : "initial",
    signature_typed: row.signature_typed || "",
    signature_drawn: row.signature_drawn || null,
    esignature_used: asBool(row.esignature_used),
    acknowledgment_text: row.acknowledgment_text || "",
    signer_ip: row.signer_ip || "",
    signer_user_agent: row.signer_user_agent || "",
    diff: safeJsonObject(row.diff_json, null),
    snapshot,
  };
}

function mapItem(row) {
  return {
    ...row,
    id: asInt(row.id),
    sort_order: asInt(row.sort_order),
    qty_thousandths: asInt(row.qty_thousandths),
    unit_price_cents: asInt(row.unit_price_cents),
    line_total_cents: asInt(row.line_total_cents),
  };
}

function cleanSourceValue(value, maxLen = 80) {
  return cleanText(value, maxLen).replace(/[^\w.\-:/ ]/g, "").slice(0, maxLen);
}

function cleanReferrerHost(value) {
  const raw = cleanText(value, 253).toLowerCase();
  if (!raw) return "";
  try {
    const host = raw.includes("://") ? new URL(raw).hostname : raw.split("/")[0];
    if (!/^[a-z0-9.-]+$/.test(host) || host.length > 253) return "";
    return host;
  } catch {
    return "";
  }
}

export async function createUser({ email, password, businessName, source = {} }) {
  const cleanEmail = validateEmail(email);
  const cleanPassword = validatePassword(password);
  const cleanBiz = cleanText(businessName, 120);
  if (!cleanBiz) throw new Error("Please enter your business name.");

  const existing = await sql("SELECT id FROM users WHERE email = $1", [cleanEmail]);
  if (existing.length) {
    dummyPasswordCheck(cleanPassword);
    return { created: false };
  }

  const passwordHash = hashPassword(cleanPassword);
  const recoveryCode = generateRecoveryCode();
  const rows = await sql(
    `INSERT INTO users (
      email, password_hash, business_name, plan, timezone, timezone_confirmed, recovery_code_hash,
      utm_source, utm_medium, utm_campaign, referrer_host
    ) VALUES ($1, $2, $3, 'free', '', FALSE, $4, $5, $6, $7, $8) RETURNING ${USER_COLUMNS}`,
    [
      cleanEmail,
      passwordHash,
      cleanBiz,
      hashRecoveryCode(recoveryCode),
      cleanSourceValue(source.utm_source),
      cleanSourceValue(source.utm_medium),
      cleanSourceValue(source.utm_campaign),
      cleanReferrerHost(source.referrer_host),
    ],
  );
  return { created: true, user: publicUser(rows[0]), recoveryCode };
}

export async function signupSourceCounts() {
  const rows = await sql(
    `SELECT utm_source, utm_medium, utm_campaign, referrer_host,
            COUNT(*)::int AS signups,
            COUNT(*) FILTER (WHERE plan = 'monthly')::int AS monthly,
            COUNT(*) FILTER (WHERE plan = 'yearly')::int AS yearly,
            COUNT(*) FILTER (WHERE plan = 'free')::int AS free
     FROM users
     GROUP BY utm_source, utm_medium, utm_campaign, referrer_host
     ORDER BY signups DESC, utm_source ASC, referrer_host ASC`,
  );
  return rows.map((row) => ({
    utm_source: row.utm_source || "",
    utm_medium: row.utm_medium || "",
    utm_campaign: row.utm_campaign || "",
    referrer_host: row.referrer_host || "",
    signups: asInt(row.signups),
    monthly: asInt(row.monthly),
    yearly: asInt(row.yearly),
    free: asInt(row.free),
  }));
}

export async function regenerateRecoveryCode(userId) {
  const recoveryCode = generateRecoveryCode();
  const rows = await sql("UPDATE users SET recovery_code_hash = $1 WHERE id = $2 RETURNING id", [
    hashRecoveryCode(recoveryCode),
    userId,
  ]);
  if (!rows[0]) throw new Error("Account not found.");
  return recoveryCode;
}

export async function consumeRecoveryCode(email, recoveryCode, newPassword) {
  const cleanEmail = cleanText(email, 254).toLowerCase();
  const result = await withTransaction(async (tx) => {
    const rows = await tx.sql("SELECT id, recovery_code_hash FROM users WHERE email = $1 FOR UPDATE", [cleanEmail]);
    const row = rows[0];
    const matched = verifyRecoveryCode(recoveryCode, row?.recovery_code_hash || "");
    if (!row || !matched) {
      throw new Error("Email or recovery code did not match.");
    }
    const cleanNew = validatePassword(newPassword);
    const nextCode = generateRecoveryCode();
    await tx.sql("UPDATE users SET password_hash = $1, recovery_code_hash = $2 WHERE id = $3", [
      hashPassword(cleanNew),
      hashRecoveryCode(nextCode),
      row.id,
    ]);
    await tx.sql("DELETE FROM sessions WHERE user_id = $1", [row.id]);
    await tx.sql("UPDATE password_resets SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL", [row.id]);
    return { userId: asInt(row.id), recoveryCode: nextCode };
  });
  return { user: await getUserById(result.userId), recoveryCode: result.recoveryCode };
}

export async function authenticateUser(email, password) {
  const cleanEmail = cleanText(email, 254).toLowerCase();
  let cleanPassword = "";
  try {
    cleanPassword = typeof password === "string" ? password : "";
  } catch {
    cleanPassword = "";
  }
  if (cleanPassword.length > 128) {
    dummyPasswordCheck("too-long-password");
    return null;
  }
  const rows = await sql(
    `SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [cleanEmail],
  );
  const row = rows[0];
  if (!row || !verifyPassword(cleanPassword, row.password_hash)) {
    if (!row) dummyPasswordCheck(cleanPassword || "missing");
    return null;
  }
  return publicUser(row);
}

export async function getLoginLock(attemptKey) {
  const rows = await sql("SELECT fail_count, locked_until FROM login_attempts WHERE attempt_key = $1", [attemptKey]);
  const row = rows[0];
  if (!row) return { locked: false, failCount: 0 };
  const lockedUntil = row.locked_until ? new Date(row.locked_until).getTime() : 0;
  if (lockedUntil && lockedUntil > Date.now()) {
    return { locked: true, failCount: asInt(row.fail_count), lockedUntil: new Date(lockedUntil).toISOString() };
  }
  return { locked: false, failCount: asInt(row.fail_count) };
}

export async function recordLoginFailure(attemptKey, { lock = true } = {}) {
  if (!attemptKey) return { locked: false, failCount: 0 };
  const rows = await sql("SELECT fail_count, locked_until FROM login_attempts WHERE attempt_key = $1", [attemptKey]);
  const row = rows[0];
  const lockedUntilMs = row?.locked_until ? new Date(row.locked_until).getTime() : 0;
  if (lockedUntilMs && lockedUntilMs > Date.now()) {
    return { locked: true, failCount: asInt(row.fail_count), lockedUntil: new Date(lockedUntilMs).toISOString() };
  }
  // If a previous lock window has expired, reset the counter before counting this new failure.
  const baseCount = lockedUntilMs ? 0 : asInt(row?.fail_count || 0);
  const nextCount = baseCount + 1;
  const lockedUntil =
    lock && nextCount >= LOGIN_MAX_FAILURES
      ? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60_000).toISOString()
      : null;
  await sql(
    `INSERT INTO login_attempts (attempt_key, fail_count, locked_until, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (attempt_key) DO UPDATE
     SET fail_count = $2, locked_until = $3, updated_at = NOW()`,
    [attemptKey, nextCount, lockedUntil],
  );
  return getLoginLock(attemptKey);
}

export async function clearLoginFailures(attemptKey) {
  if (!attemptKey) return;
  await sql("DELETE FROM login_attempts WHERE attempt_key = $1", [attemptKey]);
}

export async function getUserById(id) {
  const rows = await sql(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
    [id],
  );
  return publicUser(rows[0]);
}

export async function updateUserSettings(userId, { businessName, businessPhone, paymentInstructions, timezone, paymentMethods, customPaymentMethods, esignatureDefault } = {}) {
  const cleanBiz = cleanText(businessName, 120);
  if (!cleanBiz) throw new Error("Business name is required.");
  const cleanZone = String(timezone || "").trim();
  if (cleanZone && normalizeTimeZone(cleanZone) !== cleanZone) {
    throw new Error("Choose a valid time zone.");
  }
  const current = await getUserById(userId);
  if (!current) throw new Error("Account not found.");
  const cleanPhone = businessPhone === undefined ? current.business_phone : cleanText(businessPhone, 40);

  let methods;
  let customItems;
  if (customPaymentMethods !== undefined) {
    customItems = normalizeCustomPaymentMethods(customPaymentMethods);
    methods = { venmo: "", cashapp: "", paypal: "", zelle: "", links: [] };
  } else if (paymentMethods != null) {
    methods = paymentMethodsFromInput(paymentMethods);
    customItems = [];
  } else {
    methods = paymentMethodsFromUser(current);
    customItems = current.payment_methods || [];
  }

  let cleanPay;
  if (paymentInstructions === undefined) {
    cleanPay = current.payment_instructions;
  } else {
    const trimmed = cleanPaymentInstructions(paymentInstructions);
    const hasAnyMethods =
      customItems.length > 0 ||
      Boolean(methods.venmo || methods.cashapp || methods.paypal || methods.zelle || (methods.links && methods.links.length));
    cleanPay = trimmed || (hasAnyMethods ? "" : "Check, cash, or bank transfer.");
  }

  const nextEsignDefault =
    esignatureDefault === undefined
      ? current.esignature_default !== false
      : parseBoolFlag(esignatureDefault, current.esignature_default !== false);

  const payParams = [
    methods.venmo,
    methods.cashapp,
    methods.paypal,
    methods.zelle,
    JSON.stringify(methods.links),
    JSON.stringify(customItems),
    nextEsignDefault,
  ];
  if (cleanZone) {
    await sql(
      "UPDATE users SET business_name = $1, business_phone = $2, payment_instructions = $3, timezone = $4, timezone_confirmed = TRUE, pay_venmo = $5, pay_cashapp = $6, pay_paypal = $7, pay_zelle = $8, pay_links = $9, payment_methods = $10, esignature_default = $11 WHERE id = $12",
      [cleanBiz, cleanPhone, cleanPay, cleanZone, ...payParams, userId],
    );
  } else if (current.timezone_confirmed) {
    await sql(
      "UPDATE users SET business_name = $1, business_phone = $2, payment_instructions = $3, timezone = $4, timezone_confirmed = FALSE, pay_venmo = $5, pay_cashapp = $6, pay_paypal = $7, pay_zelle = $8, pay_links = $9, payment_methods = $10, esignature_default = $11 WHERE id = $12",
      [cleanBiz, cleanPhone, cleanPay, "", ...payParams, userId],
    );
  } else {
    // Already unconfirmed. Saving other settings must not clear a stored zone
    // or change the unset valid-until rule.
    await sql(
      "UPDATE users SET business_name = $1, business_phone = $2, payment_instructions = $3, pay_venmo = $4, pay_cashapp = $5, pay_paypal = $6, pay_zelle = $7, pay_links = $8, payment_methods = $9, esignature_default = $10 WHERE id = $11",
      [cleanBiz, cleanPhone, cleanPay, ...payParams, userId],
    );
  }
  return getUserById(userId);
}

export async function updatePaymentSettings(userId, { paymentInstructions, paymentMethods } = {}) {
  const current = await getUserById(userId);
  if (!current) throw new Error("Account not found.");
  const items = paymentMethods === undefined ? current.payment_methods || [] : normalizeCustomPaymentMethods(paymentMethods);
  let cleanPay;
  if (paymentInstructions === undefined) {
    cleanPay = current.payment_instructions;
  } else {
    const trimmed = cleanPaymentInstructions(paymentInstructions);
    cleanPay = trimmed || (items.length > 0 ? "" : "Check, cash, or bank transfer.");
  }
  await sql(
    "UPDATE users SET payment_instructions = $1, payment_methods = $2, pay_venmo = '', pay_cashapp = '', pay_paypal = '', pay_zelle = '', pay_links = '[]' WHERE id = $3",
    [cleanPay, JSON.stringify(items), userId],
  );
  return getUserById(userId);
}

export async function updateMessageSettings(userId, input = {}) {
  const current = await getUserById(userId);
  if (!current) throw new Error("Account not found.");
  const next = messageSettingsFromForm(input, current.message_settings);
  const hasPhone = Object.prototype.hasOwnProperty.call(input || {}, "business_phone");
  const cleanPhone = hasPhone ? cleanText(input.business_phone, 40) : current.business_phone;
  await sql(
    "UPDATE users SET message_settings = $1, business_phone = $2 WHERE id = $3",
    [JSON.stringify(next), cleanPhone, userId],
  );
  return getUserById(userId);
}

export async function changePassword(userId, currentPassword, newPassword) {
  const rows = await sql("SELECT password_hash FROM users WHERE id = $1", [userId]);
  if (!rows[0] || !verifyPassword(String(currentPassword || ""), rows[0].password_hash)) {
    throw new Error("Current password did not match.");
  }
  const cleanNew = validatePassword(newPassword);
  await sql("UPDATE users SET password_hash = $1 WHERE id = $2", [hashPassword(cleanNew), userId]);
  await sql("DELETE FROM sessions WHERE user_id = $1", [userId]);
}

export async function createPasswordReset(email) {
  const cleanEmail = cleanText(email, 254).toLowerCase();
  const rows = await sql("SELECT id FROM users WHERE email = $1", [cleanEmail]);
  if (!rows[0]) {
    dummyPasswordCheck("reset-dummy");
    return null;
  }
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
  await sql("UPDATE password_resets SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL", [rows[0].id]);
  await sql("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [
    rows[0].id,
    tokenHash,
    expiresAt,
  ]);
  return { token, expiresAt };
}

export async function consumePasswordReset(token, newPassword) {
  if (!token || typeof token !== "string") throw new Error("That reset link is invalid or expired.");
  const tokenHash = hashSessionToken(token);
  const userId = await withTransaction(async (tx) => {
    const rows = await tx.sql(
      "SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = $1 FOR UPDATE",
      [tokenHash],
    );
    const row = rows[0];
    if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
      throw new Error("That reset link is invalid or expired.");
    }
    const cleanNew = validatePassword(newPassword);
    await tx.sql("UPDATE users SET password_hash = $1 WHERE id = $2", [hashPassword(cleanNew), row.user_id]);
    await tx.sql("UPDATE password_resets SET used_at = NOW() WHERE id = $1", [row.id]);
    await tx.sql("DELETE FROM sessions WHERE user_id = $1", [row.user_id]);
    return asInt(row.user_id);
  });
  return getUserById(userId);
}

export async function createSession(userId) {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000).toISOString();
  await sql("INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [
    userId,
    tokenHash,
    expiresAt,
  ]);
  return { token, expiresAt };
}

export async function getUserBySessionToken(token) {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const rows = await sql(
    `SELECT u.id, u.email, u.business_name, u.business_phone, u.message_settings, u.payment_instructions, u.pay_venmo, u.pay_cashapp, u.pay_paypal, u.pay_zelle, u.pay_links, u.payment_methods, u.esignature_default, u.next_doc_number, u.plan, u.timezone, u.timezone_confirmed, u.stripe_customer_id, u.stripe_subscription_id, u.utm_source, u.utm_medium, u.utm_campaign, u.referrer_host, u.created_at, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1`,
    [tokenHash],
  );
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await sql("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
    return null;
  }
  return publicUser(row);
}

export async function deleteSession(token) {
  if (!token) return;
  await sql("DELETE FROM sessions WHERE token_hash = $1", [hashSessionToken(token)]);
}

export async function listSavedItems(ownerId) {
  const rows = await sql(
    "SELECT id, description, unit, unit_price_cents FROM saved_items WHERE owner_id = $1 ORDER BY description ASC",
    [ownerId],
  );
  return rows.map((row) => ({
    id: asInt(row.id),
    description: row.description,
    unit: row.unit,
    unit_price_cents: asInt(row.unit_price_cents),
  }));
}

export async function createSavedItem(ownerId, { description, unit, price }) {
  const desc = cleanText(description, 160);
  if (!desc) throw new Error("Item description is required.");
  const cleanUnit = cleanText(unit, 24);
  const priceCents = parseMoneyToCents(price);
  const rows = await sql(
    "INSERT INTO saved_items (owner_id, description, unit, unit_price_cents) VALUES ($1, $2, $3, $4) RETURNING id, description, unit, unit_price_cents",
    [ownerId, desc, cleanUnit, priceCents],
  );
  return {
    id: asInt(rows[0].id),
    description: rows[0].description,
    unit: rows[0].unit,
    unit_price_cents: asInt(rows[0].unit_price_cents),
  };
}

export async function deleteSavedItem(ownerId, itemId) {
  const rows = await sql("DELETE FROM saved_items WHERE id = $1 AND owner_id = $2 RETURNING id", [itemId, ownerId]);
  return rows.length > 0;
}

function parseLineItemsInput(rawItems) {
  if (rawItems === undefined || rawItems === null) return [];
  if (!Array.isArray(rawItems)) throw new Error("Line items must be sent as a list.");
  if (rawItems.length > 100) throw new Error("An estimate can have at most 100 line items.");
  const parsed = [];
  for (const raw of rawItems) {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Each line item must be a plain set of fields.");
    }
    const description = cleanText(raw.description, 200);
    const unit = cleanText(raw.unit, 24);
    const priceRaw = raw.price;
    const hasAnyContent =
      description !== "" ||
      (priceRaw !== undefined && String(typeof priceRaw === "object" ? "" : priceRaw).trim() !== "" && String(priceRaw).trim() !== "0");
    if (!hasAnyContent) continue;
    if (!description) throw new Error("Each priced line item needs a description.");
    if (priceRaw !== undefined && priceRaw !== null && typeof priceRaw === "object") {
      throw new Error("Please send text in a plain text format.");
    }
    const qty_thousandths = parseQtyToThousandths(raw.qty ?? 1);
    const unit_price_cents = parseMoneyToCents(priceRaw ?? 0);
    parsed.push({ description, qty_thousandths, unit, unit_price_cents });
  }
  return parsed;
}

async function getEstimateItems(estimateId, query = sql) {
  const rows = await query(
    "SELECT id, sort_order, description, qty_thousandths, unit, unit_price_cents, line_total_cents FROM estimate_items WHERE estimate_id = $1 ORDER BY sort_order ASC, id ASC",
    [estimateId],
  );
  return rows.map(mapItem);
}

export async function getEstimateForOwner(ownerId, estimateId) {
  const rows = await sql(
    `SELECT e.*, i.id AS invoice_id, i.status AS invoice_status, i.paid_at AS invoice_paid_at
     FROM estimates e
     LEFT JOIN invoices i ON i.estimate_id = e.id AND i.owner_id = e.owner_id
     WHERE e.id = $1 AND e.owner_id = $2`,
    [estimateId, ownerId],
  );
  const est = mapEstimate(rows[0]);
  if (!est) return null;
  est.items = await getEstimateItems(est.id);
  if (est.invoice_status === "paid" && !est.invoice_paid_at) est.invoice_status = "unpaid";
  est.approval_records = await listApprovalRecordsForOwner(ownerId, est.id);
  return est;
}

async function listApprovalRecordsForOwner(ownerId, estimateId) {
  const rows = await sql(
    `SELECT id, estimate_id, owner_id, approver_name, approved_at, timezone, snapshot_json,
            revision, approval_type, signature_typed, signature_drawn, esignature_used,
            acknowledgment_text, signer_ip, signer_user_agent, diff_json
     FROM estimate_approval_records
     WHERE estimate_id = $1 AND owner_id = $2
     ORDER BY approved_at DESC, id DESC`,
    [estimateId, ownerId],
  );
  return rows.map(mapApprovalRecord);
}

export async function getApprovalRecordForOwner(ownerId, estimateId, recordId = null) {
  const estimate = await getEstimateForOwner(ownerId, estimateId);
  if (!estimate) return null;
  const records = estimate.approval_records || [];
  const record = recordId ? records.find((row) => row.id === Number(recordId)) : records[0];
  if (!record) return null;
  return { estimate, record, records };
}

export async function countEstimatesThisMonth(user, now = new Date()) {
  const ownerId = typeof user === "object" ? user.id : user;
  const source = typeof user === "object" ? user : {};
  const rows = await sql(
    "SELECT COUNT(*)::int AS n FROM estimates WHERE owner_id = $1 AND created_at >= $2",
    [ownerId, monthStartIso(source, now)],
  );
  return asInt(rows[0]?.n || 0);
}

export async function getPlanUsage(user) {
  const used = await countEstimatesThisMonth(user);
  const unlimited = user.plan === "monthly" || user.plan === "yearly";
  return {
    plan: user.plan || "free",
    used,
    limit: unlimited ? null : FREE_ESTIMATE_LIMIT,
    remaining: unlimited ? null : Math.max(0, FREE_ESTIMATE_LIMIT - used),
    atLimit: !unlimited && used >= FREE_ESTIMATE_LIMIT,
  };
}

async function assertCanCreateEstimate(user) {
  if (user.plan === "monthly" || user.plan === "yearly") return;
  const used = await countEstimatesThisMonth(user);
  if (used >= FREE_ESTIMATE_LIMIT) {
    const err = new Error(
      `The free plan includes ${FREE_ESTIMATE_LIMIT} estimates each month. You have used all ${FREE_ESTIMATE_LIMIT} for this month. Monthly is ${PLAN_MONTHLY_PRICE}/month and Yearly is ${PLAN_YEARLY_PRICE}/year for unlimited estimates.`,
    );
    err.statusCode = 402;
    err.code = "FREE_LIMIT";
    throw err;
  }
}

// The phone number lives in customer_contact. Accept customer_phone as an alias.
function phoneInput(payload) {
  if (payload.customer_phone !== undefined) return payload.customer_phone;
  return payload.customer_contact;
}

export const SEND_CHANNELS = [
  "sms",
  "email",
  "both",
  "imessage",
  "android_sms",
  "messenger",
  "whatsapp",
  "native_share",
  "copy",
  "link",
];

export function normalizeSendChannel(value) {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (raw === "text") return "sms";
  return SEND_CHANNELS.includes(raw) ? raw : "";
}

export async function createEstimate(user, payload = {}) {
  const customerName = cleanText(payload.customer_name, 120);
  const customerContact = cleanText(phoneInput(payload) ?? "", 120);
  const customerEmail = cleanText(payload.customer_email, 200);
  const jobSite = cleanText(payload.job_site, 240);
  const jobTitle = cleanText(payload.job_title, 160);
  const notIncluded = cleanText(payload.not_included, 500);
  const validUntil = cleanText(payload.valid_until, 40);
  const taxRateBps = parseTaxPercentToBps(payload.tax_percent ?? 0);
  const parsedItems = parseLineItemsInput(payload.items || []);
  if (parsedItems.length === 0) {
    throw new Error("Add at least one line item before saving.");
  }
  const totals = computeDocumentTotals(parsedItems, taxRateBps);
  const depositCents = asDepositCents(payload.deposit, totals.total_cents);

  return withTransaction(async (tx) => {
    const numRows = await tx.sql(
      "SELECT plan, timezone, timezone_confirmed, next_doc_number FROM users WHERE id = $1 FOR UPDATE",
      [user.id],
    );
    const lockedUser = numRows[0] || {};
    const livePlan = lockedUser.plan || "free";
    if (livePlan !== "monthly" && livePlan !== "yearly") {
      const countRows = await tx.sql(
        "SELECT COUNT(*)::int AS n FROM estimates WHERE owner_id = $1 AND created_at >= $2",
        [
          user.id,
          monthStartIso(
            { timezone: lockedUser.timezone || "", timezone_confirmed: asBool(lockedUser.timezone_confirmed) },
            new Date(),
          ),
        ],
      );
      if (asInt(countRows[0]?.n || 0) >= FREE_ESTIMATE_LIMIT) {
        const err = new Error(
          `The free plan includes ${FREE_ESTIMATE_LIMIT} estimates each month. You have used all ${FREE_ESTIMATE_LIMIT} for this month. Monthly is ${PLAN_MONTHLY_PRICE}/month and Yearly is ${PLAN_YEARLY_PRICE}/year for unlimited estimates.`,
        );
        err.statusCode = 402;
        err.code = "FREE_LIMIT";
        throw err;
      }
    }
    const docNumber = asInt(lockedUser.next_doc_number || 1001);
    await tx.sql("UPDATE users SET next_doc_number = $1 WHERE id = $2", [docNumber + 1, user.id]);
    const shareToken = generateShareToken();
    const esignatureEnabled =
      payload.esignature_enabled !== undefined
        ? parseBoolFlag(payload.esignature_enabled, true)
        : user.esignature_default !== false;
    const inserted = await tx.sql(
      `INSERT INTO estimates (
        owner_id, doc_number, share_token, customer_name, customer_contact,
        job_title, not_included, valid_until, status,
        subtotal_cents, tax_rate_bps, tax_cents, total_cents, deposit_cents,
        customer_email, job_site, revision, esignature_enabled, pending_diff_json
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'draft',$9,$10,$11,$12,$13,$14,$15,1,$16,'')
      RETURNING id`,
      [
        user.id,
        docNumber,
        shareToken,
        customerName,
        customerContact,
        jobTitle,
        notIncluded,
        validUntil,
        totals.subtotal_cents,
        totals.tax_rate_bps,
        totals.tax_cents,
        totals.total_cents,
        depositCents,
        customerEmail,
        jobSite,
        esignatureEnabled,
      ],
    );
    const estimateId = asInt(inserted[0].id);
    for (let idx = 0; idx < totals.items.length; idx++) {
      const item = totals.items[idx];
      await tx.sql(
        `INSERT INTO estimate_items (estimate_id, sort_order, description, qty_thousandths, unit, unit_price_cents, line_total_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [estimateId, idx, item.description, item.qty_thousandths, item.unit, item.unit_price_cents, item.line_total_cents],
      );
    }
    return estimateId;
  }).then((id) => getEstimateForOwner(user.id, id));
}

export async function updateEstimate(ownerId, estimateId, payload = {}) {
  const savedId = await withTransaction(async (tx) => {
    const rows = await tx.sql("SELECT * FROM estimates WHERE id = $1 AND owner_id = $2 FOR UPDATE", [
      estimateId,
      ownerId,
    ]);
    const existing = mapEstimate(rows[0]);
    if (!existing) return null;
    existing.items = await getEstimateItems(existing.id, tx.sql);
    if (existing.status === "invoiced") throw new Error("Invoiced estimates cannot be edited.");

    const customerName =
      payload.customer_name !== undefined ? cleanText(payload.customer_name, 120) : existing.customer_name;
    const phoneValue = phoneInput(payload);
    const customerContact =
      phoneValue !== undefined ? cleanText(phoneValue, 120) : existing.customer_contact;
    const customerEmail =
      payload.customer_email !== undefined ? cleanText(payload.customer_email, 200) : existing.customer_email || "";
    const jobSite = payload.job_site !== undefined ? cleanText(payload.job_site, 240) : existing.job_site || "";
    const jobTitle = payload.job_title !== undefined ? cleanText(payload.job_title, 160) : existing.job_title;
    const notIncluded =
      payload.not_included !== undefined ? cleanText(payload.not_included, 500) : existing.not_included;
    const validUntil = payload.valid_until !== undefined ? cleanText(payload.valid_until, 40) : existing.valid_until;
    const taxRateBps =
      payload.tax_percent !== undefined ? parseTaxPercentToBps(payload.tax_percent) : existing.tax_rate_bps;

    const itemsToUse =
      payload.items !== undefined
        ? parseLineItemsInput(payload.items)
        : existing.items.map((it) => ({
            description: it.description,
            qty_thousandths: it.qty_thousandths,
            unit: it.unit,
            unit_price_cents: it.unit_price_cents,
          }));
    if (itemsToUse.length === 0) throw new Error("Add at least one line item before saving.");
    const totals = computeDocumentTotals(itemsToUse, taxRateBps);
    const depositCents =
      payload.deposit !== undefined ? asDepositCents(payload.deposit, totals.total_cents) : existing.deposit_cents;
    if (depositCents != null && depositCents > totals.total_cents) {
      throw new Error("Deposit cannot be more than the total.");
    }

    const changed =
      customerName !== existing.customer_name ||
      customerContact !== existing.customer_contact ||
      jobSite !== (existing.job_site || "") ||
      jobTitle !== existing.job_title ||
      notIncluded !== existing.not_included ||
      validUntil !== existing.valid_until ||
      taxRateBps !== existing.tax_rate_bps ||
      totals.total_cents !== existing.total_cents ||
      depositCents !== existing.deposit_cents ||
      itemsToUse.length !== existing.items.length ||
      itemsToUse.some((it, i) => {
        const prev = existing.items[i];
        return (
          it.description !== prev.description ||
          it.qty_thousandths !== prev.qty_thousandths ||
          it.unit !== prev.unit ||
          it.unit_price_cents !== prev.unit_price_cents
        );
      });

    const esignatureEnabled =
      payload.esignature_enabled !== undefined
        ? parseBoolFlag(payload.esignature_enabled, existing.esignature_enabled)
        : existing.esignature_enabled;

    let nextStatus = existing.status;
    let approvedAt = existing.approved_at;
    let approvedByName = existing.approved_by_name || "";
    let changedAfterApproval = existing.changed_after_approval;
    let nextRevision = Math.max(1, asInt(existing.revision || 1));
    let pendingDiffJson = existing.pending_diff ? JSON.stringify(existing.pending_diff) : "";

    const updatedCandidate = {
      customer_name: customerName,
      customer_contact: customerContact,
      customer_email: customerEmail,
      job_site: jobSite,
      job_title: jobTitle,
      not_included: notIncluded,
      valid_until: validUntil,
      subtotal_cents: totals.subtotal_cents,
      tax_rate_bps: totals.tax_rate_bps,
      tax_cents: totals.tax_cents,
      total_cents: totals.total_cents,
      deposit_cents: depositCents,
      items: totals.items,
    };

    if ((existing.status === "accepted" || existing.changed_after_approval) && changed) {
      const prevApprovalRows = await tx.sql(
        `SELECT revision, snapshot_json
         FROM estimate_approval_records
         WHERE estimate_id = $1 AND owner_id = $2
         ORDER BY approved_at DESC, id DESC
         LIMIT 1`,
        [estimateId, ownerId],
      );
      const prevRec = prevApprovalRows[0];
      const baseSnapshot = prevRec ? safeJsonObject(prevRec.snapshot_json, snapshotFromEstimate(existing)) : snapshotFromEstimate(existing);
      const prevRecRevision = prevRec ? Math.max(1, asInt(prevRec.revision || 1)) : nextRevision;
      const diff = computeEstimateDiff(baseSnapshot, updatedCandidate);
      pendingDiffJson = JSON.stringify(diff);
      if (existing.status === "accepted") {
        nextStatus = "sent";
        approvedAt = null;
        approvedByName = "";
        changedAfterApproval = true;
        nextRevision = Math.max(nextRevision, prevRecRevision) + 1;
      } else {
        nextRevision = Math.max(nextRevision, prevRecRevision + 1);
      }
    }
    if (existing.status === "declined") {
      nextStatus = "draft";
    }

    await tx.sql(
      `UPDATE estimates
       SET customer_name = $1, customer_contact = $2, job_title = $3, not_included = $4, valid_until = $5,
           subtotal_cents = $6, tax_rate_bps = $7, tax_cents = $8, total_cents = $9, deposit_cents = $10,
           status = $11, approved_at = $12, approved_by_name = $13, changed_after_approval = $14,
           decline_note = CASE WHEN $11 = 'draft' THEN '' ELSE decline_note END,
           declined_at = CASE WHEN $11 = 'draft' THEN NULL ELSE declined_at END,
           customer_email = $17, job_site = $18,
           revision = $19, esignature_enabled = $20, pending_diff_json = $21,
           updated_at = NOW()
       WHERE id = $15 AND owner_id = $16`,
      [
        customerName,
        customerContact,
        jobTitle,
        notIncluded,
        validUntil,
        totals.subtotal_cents,
        totals.tax_rate_bps,
        totals.tax_cents,
        totals.total_cents,
        depositCents,
        nextStatus,
        approvedAt,
        approvedByName,
        changedAfterApproval,
        estimateId,
        ownerId,
        customerEmail,
        jobSite,
        nextRevision,
        esignatureEnabled,
        pendingDiffJson,
      ],
    );

    if (payload.items !== undefined) {
      await tx.sql("DELETE FROM estimate_items WHERE estimate_id = $1", [estimateId]);
      for (let idx = 0; idx < totals.items.length; idx++) {
        const item = totals.items[idx];
        await tx.sql(
          `INSERT INTO estimate_items (estimate_id, sort_order, description, qty_thousandths, unit, unit_price_cents, line_total_cents)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [estimateId, idx, item.description, item.qty_thousandths, item.unit, item.unit_price_cents, item.line_total_cents],
        );
      }
    }

    return estimateId;
  });

  if (!savedId) return null;
  return getEstimateForOwner(ownerId, savedId);
}

export async function markEstimateSent(ownerId, estimateId, channel = "") {
  const existing = await getEstimateForOwner(ownerId, estimateId);
  if (!existing) return null;
  if (!existing.customer_name) throw new Error("Add a customer name before sending.");
  if (existing.items.length === 0) throw new Error("Add at least one line item before sending.");
  if (existing.total_cents <= 0) throw new Error("Add a price above $0 before sending.");
  const via = normalizeSendChannel(channel);
  if (existing.status === "draft" || existing.status === "changes_requested") {
    await sql(
      "UPDATE estimates SET status = 'sent', sent_at = COALESCE(sent_at, NOW()), sent_via = CASE WHEN $3 <> '' THEN $3 ELSE sent_via END, updated_at = NOW() WHERE id = $1 AND owner_id = $2",
      [estimateId, ownerId, via],
    );
  } else if (via) {
    await sql("UPDATE estimates SET sent_via = $3 WHERE id = $1 AND owner_id = $2", [estimateId, ownerId, via]);
  }
  return getEstimateForOwner(ownerId, estimateId);
}

export async function getPublicEstimateByToken(token) {
  if (!token || typeof token !== "string") return null;
  const rows = await sql(
    `SELECT e.id, e.doc_number, e.share_token, e.customer_name, e.job_title, e.job_site,
            e.not_included, e.valid_until, e.status,
            e.subtotal_cents, e.tax_rate_bps, e.tax_cents, e.total_cents, e.deposit_cents,
            e.changed_after_approval, e.revision, e.esignature_enabled, e.pending_diff_json,
            e.decline_note, e.declined_at,
            e.sent_at, e.approved_at, e.approved_by_name, e.change_request_note, e.change_requested_at,
            u.business_name, u.timezone, u.timezone_confirmed
     FROM estimates e
     JOIN users u ON u.id = e.owner_id
     WHERE e.share_token = $1`,
    [token],
  );
  const row = rows[0];
  if (!row) return null;
  if (row.status === "draft") return null;
  const items = await getEstimateItems(row.id);
  const records = await listPublicApprovalRecords(row.id);
  const { id: _internalId, ...publicDoc } = mapEstimate(row);
  return {
    ...publicDoc,
    items,
    business_name: row.business_name,
    timezone: row.timezone || "",
    timezone_confirmed: asBool(row.timezone_confirmed),
    approval_records: records.map(({ snapshot, owner_id, estimate_id, signer_ip, signer_user_agent, signature_drawn, ...rest }) => rest),
    has_approval_record: records.length > 0,
    content_version: estimateContentVersion({ ...publicDoc, items }),
  };
}

async function listPublicApprovalRecords(estimateId) {
  const rows = await sql(
    `SELECT id, estimate_id, approver_name, approved_at, timezone, snapshot_json,
            revision, approval_type, signature_typed, signature_drawn, esignature_used,
            acknowledgment_text, diff_json
     FROM estimate_approval_records
     WHERE estimate_id = $1
     ORDER BY approved_at DESC, id DESC`,
    [estimateId],
  );
  return rows.map(mapApprovalRecord);
}

export async function getPublicApprovalRecord(token, recordId = null) {
  if (!token || typeof token !== "string") return null;
  const rows = await sql("SELECT id, status, share_token FROM estimates WHERE share_token = $1", [token]);
  const row = rows[0];
  if (!row || row.status === "draft") return null;
  const records = await listPublicApprovalRecords(row.id);
  const record = recordId ? records.find((item) => item.id === Number(recordId)) : records[0];
  if (!record) return null;
  const doc = await getPublicEstimateByToken(token);
  if (!doc) return null;
  return { doc, record, records };
}

export async function approveEstimateByToken(token, approverName = "", contentVersion = "", options = {}) {
  const expectedVersion = readContentVersion(contentVersion);
  const outcome = await withTransaction(async (tx) => {
    const rows = await tx.sql("SELECT * FROM estimates WHERE share_token = $1 FOR UPDATE", [token]);
    const row = rows[0];
    if (!row || row.status === "draft") return { missing: true };
    if (row.status === "invoiced" || row.status === "accepted") return { ok: true };
    if (row.status === "declined") {
      throw new Error("This estimate was declined. Ask the business to send an updated estimate.");
    }
    const ownerRows = await tx.sql("SELECT business_name, timezone, timezone_confirmed FROM users WHERE id = $1", [row.owner_id]);
    if (validUntilHasPassed(row.valid_until, new Date(), expiryTimeZone(ownerRows[0]))) {
      const err = new Error("This estimate has expired. Ask the business to extend the valid-until date.");
      err.statusCode = 400;
      throw err;
    }
    const current = mapEstimate(row);
    current.items = await getEstimateItems(current.id, tx.sql);
    if (expectedVersion && expectedVersion !== estimateContentVersion(current)) {
      const err = new Error("This estimate changed. Please review the updated estimate before approving.");
      err.statusCode = 409;
      throw err;
    }

    const esignEnabled = current.esignature_enabled !== false;
    const rawTyped = options.signatureTyped !== undefined && options.signatureTyped !== ""
      ? options.signatureTyped
      : approverName;
    const cleanTyped = cleanText(rawTyped, 120);
    const drawnSignature = validateSignatureDataUri(options.signatureDrawn);
    const acknowledged = parseBoolFlag(options.esignAcknowledged, false);

    if (esignEnabled) {
      if (!cleanTyped) {
        const err = new Error("Please type your full name to sign and approve.");
        err.statusCode = 400;
        throw err;
      }
      if (!acknowledged) {
        const err = new Error("Please check the acknowledgment box confirming you understand the scope, pricing, and that you are not being charged now.");
        err.statusCode = 400;
        throw err;
      }
    }

    const cleanName = cleanTyped || cleanText(approverName, 120) || current.customer_name || "Customer";
    const signatureTyped = esignEnabled ? cleanTyped : cleanTyped || "";
    const acknowledgmentText = esignEnabled ? DEFAULT_ACKNOWLEDGMENT_TEXT : "";
    const signerIp = cleanText(options.signerIp || "", 80);
    const signerUserAgent = cleanText(options.signerUserAgent || "", 300);

    const prevRecords = await tx.sql(
      `SELECT id, revision, snapshot_json
       FROM estimate_approval_records
       WHERE estimate_id = $1 AND owner_id = $2
       ORDER BY approved_at DESC, id DESC
       LIMIT 1`,
      [current.id, row.owner_id],
    );
    const prevRec = prevRecords[0];
    const approvalType = prevRec ? "change_order" : "initial";
    const prevRevision = prevRec ? Math.max(1, asInt(prevRec.revision || 1)) : 0;
    const recordRevision = prevRec
      ? Math.max(Math.max(1, asInt(current.revision || 1)), prevRevision + 1)
      : Math.max(1, asInt(current.revision || 1));
    let diffJson = "";
    if (prevRec) {
      const prevSnap = safeJsonObject(prevRec.snapshot_json, null);
      if (prevSnap) {
        diffJson = JSON.stringify(computeEstimateDiff(prevSnap, current));
      } else if (current.pending_diff) {
        diffJson = JSON.stringify(current.pending_diff);
      }
    }

    const snapshot = {
      ...snapshotFromEstimate(current),
      business_name: ownerRows[0]?.business_name || "",
      doc_number: current.doc_number,
      customer_email: current.customer_email || "",
      revision: recordRevision,
    };
    const approvedAt = nowIso();
    const updated = await tx.sql(
      `UPDATE estimates
       SET status = 'accepted', approved_at = $1, approved_by_name = $2,
           changed_after_approval = FALSE, pending_diff_json = '', revision = $3, updated_at = NOW()
       WHERE id = $4 AND status IN ('sent', 'changes_requested')
       RETURNING id, owner_id`,
      [approvedAt, cleanName, recordRevision, current.id],
    );
    if (!updated[0]) return { ok: true };
    await tx.sql(
      `INSERT INTO estimate_approval_records (
         estimate_id, owner_id, approver_name, approved_at, timezone, snapshot_json,
         revision, approval_type, signature_typed, signature_drawn, esignature_used,
         acknowledgment_text, signer_ip, signer_user_agent, diff_json
       )
       VALUES ($1, $2, $3, $4, 'UTC', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        current.id,
        updated[0].owner_id,
        cleanName,
        approvedAt,
        JSON.stringify(snapshot),
        recordRevision,
        approvalType,
        signatureTyped,
        drawnSignature,
        esignEnabled,
        acknowledgmentText,
        signerIp,
        signerUserAgent,
        diffJson,
      ],
    );
    return { ok: true };
  });
  if (outcome.missing) return null;
  return getPublicEstimateByToken(token);
}

export async function requestChangesByToken(token, note) {
  const cleanNote = cleanText(note, 1000);
  if (!cleanNote) throw new Error("Please tell us what you would like changed.");
  const outcome = await withTransaction(async (tx) => {
    const rows = await tx.sql("SELECT id, owner_id, status, valid_until FROM estimates WHERE share_token = $1 FOR UPDATE", [token]);
    const row = rows[0];
    if (!row || row.status === "draft") return { missing: true };
    if (row.status === "accepted" || row.status === "invoiced") {
      throw new Error("This estimate has already been approved.");
    }
    if (row.status === "declined") {
      throw new Error("This estimate was declined. Ask the business to send an updated estimate.");
    }
    const ownerRows = await tx.sql("SELECT timezone, timezone_confirmed FROM users WHERE id = $1", [row.owner_id]);
    if (validUntilHasPassed(row.valid_until, new Date(), expiryTimeZone(ownerRows[0]))) {
      const err = new Error("This estimate has expired. Ask the business to extend the valid-until date.");
      err.statusCode = 400;
      throw err;
    }
    await tx.sql(
      `UPDATE estimates
       SET status = 'changes_requested', change_request_note = $1, change_requested_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND status IN ('sent', 'changes_requested')`,
      [cleanNote, row.id],
    );
    return { ok: true };
  });
  if (outcome.missing) return null;
  return getPublicEstimateByToken(token);
}

export async function declineEstimateByToken(token, note = "") {
  const cleanNote = cleanText(note, 500);
  const outcome = await withTransaction(async (tx) => {
    const rows = await tx.sql("SELECT id, owner_id, status, valid_until FROM estimates WHERE share_token = $1 FOR UPDATE", [token]);
    const row = rows[0];
    if (!row || row.status === "draft") return { missing: true };
    if (row.status === "accepted" || row.status === "invoiced") {
      throw new Error("This estimate has already been approved.");
    }
    if (row.status === "declined") return { ok: true };
    const ownerRows = await tx.sql("SELECT timezone, timezone_confirmed FROM users WHERE id = $1", [row.owner_id]);
    if (validUntilHasPassed(row.valid_until, new Date(), expiryTimeZone(ownerRows[0]))) {
      const err = new Error("This estimate has expired. Ask the business to extend the valid-until date.");
      err.statusCode = 400;
      throw err;
    }
    await tx.sql(
      `UPDATE estimates
       SET status = 'declined', decline_note = $1, declined_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND status IN ('sent', 'changes_requested')`,
      [cleanNote, row.id],
    );
    return { ok: true };
  });
  if (outcome.missing) return null;
  return getPublicEstimateByToken(token);
}

async function getInvoiceItems(invoiceId) {
  const rows = await sql(
    "SELECT id, sort_order, description, qty_thousandths, unit, unit_price_cents, line_total_cents FROM invoice_items WHERE invoice_id = $1 ORDER BY sort_order ASC, id ASC",
    [invoiceId],
  );
  return rows.map(mapItem);
}

export async function getInvoiceForOwner(ownerId, invoiceId) {
  const rows = await sql(
    `SELECT i.*, e.doc_number AS source_estimate_number
     FROM invoices i
     LEFT JOIN estimates e ON e.id = i.estimate_id
     WHERE i.id = $1 AND i.owner_id = $2`,
    [invoiceId, ownerId],
  );
  const inv = mapInvoice(rows[0]);
  if (!inv) return null;
  inv.items = await getInvoiceItems(inv.id);
  return inv;
}

export async function convertEstimateToInvoice(ownerId, estimateId) {
  const user = await getUserById(ownerId);
  const outcome = await withTransaction(async (tx) => {
    const rows = await tx.sql("SELECT * FROM estimates WHERE id = $1 AND owner_id = $2 FOR UPDATE", [
      estimateId,
      ownerId,
    ]);
    const est = mapEstimate(rows[0]);
    if (!est) return { missing: true };
    est.items = await getEstimateItems(est.id, tx.sql);

    const existingInv = await tx.sql("SELECT id FROM invoices WHERE estimate_id = $1 AND owner_id = $2", [
      estimateId,
      ownerId,
    ]);
    if (existingInv[0]) return { invoiceId: asInt(existingInv[0].id) };

    if (est.status !== "accepted") {
      throw new Error("Only an approved estimate can become an invoice.");
    }
    if (!est.customer_name || est.items.length === 0) {
      throw new Error("Estimate must have a customer name and at least one line item.");
    }

    const records = await tx.sql(
      `SELECT snapshot_json
       FROM estimate_approval_records
       WHERE estimate_id = $1 AND owner_id = $2
       ORDER BY approved_at DESC, id DESC
       LIMIT 1`,
      [estimateId, ownerId],
    );
    if (records[0]) {
      let snapshot = {};
      try {
        snapshot = JSON.parse(records[0].snapshot_json || "{}");
      } catch {
        snapshot = {};
      }
      if (!snapshotsMatch(est, snapshot)) {
        await tx.sql(
          `UPDATE estimates
           SET status = 'sent', approved_at = NULL, approved_by_name = '', changed_after_approval = TRUE, updated_at = NOW()
           WHERE id = $1 AND owner_id = $2`,
          [estimateId, ownerId],
        );
        return { changed: true };
      }
    }

    const shareToken = generateShareToken();
    const inserted = await tx.sql(
      `INSERT INTO invoices (
        owner_id, estimate_id, doc_number, share_token,
        customer_name, customer_contact, job_title, payment_instructions, payment_methods_json,
        status, subtotal_cents, tax_rate_bps, tax_cents, total_cents, deposit_cents,
        job_site, customer_email
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'unpaid',$10,$11,$12,$13,$14,$15,$16)
      RETURNING id`,
      [
        ownerId,
        est.id,
        est.doc_number,
        shareToken,
        est.customer_name,
        est.customer_contact,
        est.job_title,
        user.payment_instructions,
        JSON.stringify(paymentMethodsFromUser(user)),
        est.subtotal_cents,
        est.tax_rate_bps,
        est.tax_cents,
        est.total_cents,
        est.deposit_cents,
        est.job_site || "",
        est.customer_email || "",
      ],
    );
    const id = asInt(inserted[0].id);
    for (const item of est.items) {
      await tx.sql(
        `INSERT INTO invoice_items (invoice_id, sort_order, description, qty_thousandths, unit, unit_price_cents, line_total_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [id, item.sort_order, item.description, item.qty_thousandths, item.unit, item.unit_price_cents, item.line_total_cents],
      );
    }
    const marked = await tx.sql(
      "UPDATE estimates SET status = 'invoiced', updated_at = NOW() WHERE id = $1 AND owner_id = $2 AND status = 'accepted' RETURNING id",
      [est.id, ownerId],
    );
    if (!marked[0]) throw new Error("Only an approved estimate can become an invoice.");
    return { invoiceId: id };
  });

  if (outcome.missing) return null;
  if (outcome.changed) {
    throw new Error("This estimate changed after approval. Ask the customer to approve the updated version before invoicing.");
  }
  return getInvoiceForOwner(ownerId, outcome.invoiceId);
}

export async function setInvoiceStatus(ownerId, invoiceId, status) {
  if (status !== "paid" && status !== "unpaid") throw new Error("Invalid invoice status.");
  const existing = await getInvoiceForOwner(ownerId, invoiceId);
  if (!existing) return null;
  if (status === "paid") {
    await sql(
      "UPDATE invoices SET status = 'paid', paid_at = COALESCE(paid_at, NOW()), updated_at = NOW() WHERE id = $1 AND owner_id = $2",
      [invoiceId, ownerId],
    );
  } else {
    await sql(
      "UPDATE invoices SET status = 'unpaid', paid_at = NULL, updated_at = NOW() WHERE id = $1 AND owner_id = $2",
      [invoiceId, ownerId],
    );
  }
  return getInvoiceForOwner(ownerId, invoiceId);
}

export async function markInvoiceSent(ownerId, invoiceId, channel = "") {
  const existing = await getInvoiceForOwner(ownerId, invoiceId);
  if (!existing) return null;
  const via = normalizeSendChannel(channel);
  await sql(
    "UPDATE invoices SET sent_at = COALESCE(sent_at, NOW()), sent_via = CASE WHEN $3 <> '' THEN $3 ELSE sent_via END, updated_at = NOW() WHERE id = $1 AND owner_id = $2",
    [invoiceId, ownerId, via],
  );
  return getInvoiceForOwner(ownerId, invoiceId);
}

export async function getPublicInvoiceByToken(token) {
  if (!token || typeof token !== "string") return null;
  const rows = await sql(
    `SELECT i.id, i.doc_number, i.share_token, i.customer_name, i.job_title, i.job_site,
            i.payment_instructions, i.payment_methods_json, i.due_label, i.status,
            i.subtotal_cents, i.tax_rate_bps, i.tax_cents, i.total_cents, i.deposit_cents,
            i.paid_at, i.created_at, u.business_name
     FROM invoices i
     JOIN users u ON u.id = i.owner_id
     WHERE i.share_token = $1`,
    [token],
  );
  const row = rows[0];
  if (!row) return null;
  const items = await getInvoiceItems(row.id);
  const mapped = mapInvoice(row);
  const { id: _internalId, ...publicDoc } = mapped;
  return { ...publicDoc, items, business_name: row.business_name };
}

export async function listWorkspaceRecords(ownerId) {
  const estimates = (
    await sql(
      `SELECT e.id, e.doc_number, e.share_token, e.customer_name, e.customer_contact, e.job_title,
              e.status, e.subtotal_cents, e.tax_cents, e.total_cents, e.sent_at, e.approved_at,
              e.change_request_note, e.created_at, e.updated_at,
              i.id AS invoice_id, i.status AS invoice_status, i.paid_at AS invoice_paid_at
       FROM estimates e
       LEFT JOIN invoices i ON i.estimate_id = e.id AND i.owner_id = e.owner_id
       WHERE e.owner_id = $1
       ORDER BY e.updated_at DESC, e.id DESC`,
      [ownerId],
    )
  ).map((row) => {
    const mapped = mapEstimate(row);
    if (mapped.invoice_status === "paid" && !mapped.invoice_paid_at) mapped.invoice_status = "unpaid";
    return mapped;
  });

  const invoices = (
    await sql(
      `SELECT id, estimate_id, doc_number, share_token, customer_name, customer_contact, job_title,
              status, subtotal_cents, tax_cents, total_cents, deposit_cents, sent_at, paid_at, reminded_at, created_at, updated_at
       FROM invoices
       WHERE owner_id = $1
       ORDER BY updated_at DESC, id DESC`,
      [ownerId],
    )
  ).map(mapInvoice);

  const unpaidInvoices = invoices.filter((inv) => inv.status === "unpaid");
  const unpaidTotalCents = unpaidInvoices.reduce((sum, inv) => sum + invoiceBalanceCents(inv), 0);

  return {
    estimates,
    invoices,
    summary: {
      unpaid_count: unpaidInvoices.length,
      unpaid_total_cents: unpaidTotalCents,
      total_estimates: estimates.length,
      total_invoices: invoices.length,
    },
  };
}

export async function listUnpaidInvoices(ownerId) {
  const rows = await sql(
    `SELECT id, estimate_id, doc_number, share_token, customer_name, customer_contact, job_title,
            status, total_cents, deposit_cents, sent_at, paid_at, reminded_at, created_at, updated_at
     FROM invoices
     WHERE owner_id = $1 AND NOT (status = 'paid' AND paid_at IS NOT NULL)
     ORDER BY COALESCE(sent_at, created_at) ASC, id ASC`,
    [ownerId],
  );
  return rows.map(mapInvoice);
}

export async function markInvoiceReminded(ownerId, invoiceId) {
  const existing = await getInvoiceForOwner(ownerId, invoiceId);
  if (!existing) return null;
  if (existing.status === "paid" && existing.paid_at) {
    throw new Error("Paid invoices are not on the unpaid list.");
  }
  await sql(
    "UPDATE invoices SET reminded_at = NOW(), updated_at = NOW() WHERE id = $1 AND owner_id = $2",
    [invoiceId, ownerId],
  );
  return getInvoiceForOwner(ownerId, invoiceId);
}

export async function createDemoRequest({ name, email, trade = "", crewSize = "", message = "", ipAddress = "" }) {
  const cleanName = String(name || "").trim().slice(0, 120);
  const cleanEmail = String(email || "").trim().toLowerCase().slice(0, 200);
  const cleanTrade = String(trade || "").trim().slice(0, 80);
  const cleanCrew = String(crewSize || "").trim().slice(0, 40);
  const cleanMessage = String(message || "").trim().slice(0, 2000);
  const cleanIp = String(ipAddress || "").trim().slice(0, 80);
  if (!cleanName) {
    const err = new Error("Enter your name.");
    err.statusCode = 400;
    throw err;
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    const err = new Error("Enter a valid email address.");
    err.statusCode = 400;
    throw err;
  }
  const rows = await sql(
    `INSERT INTO demo_requests (name, email, trade, crew_size, message, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, name, email, trade, crew_size, message, created_at`,
    [cleanName, cleanEmail, cleanTrade, cleanCrew, cleanMessage, cleanIp],
  );
  return rows[0];
}

export const ESTIMATE_STATUSES = ["draft", "sent", "changes_requested", "accepted", "declined", "invoiced"];

export const ESTIMATE_STATUS_LABELS = {
  draft: "Draft",
  sent: "Sent",
  changes_requested: "Changes requested",
  accepted: "Accepted",
  declined: "Declined",
  invoiced: "Invoiced",
};

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

// Permanently deletes one of the owner's estimates. Line items and approval
// records cascade; a linked invoice keeps existing with estimate_id set to NULL.
export async function deleteEstimate(ownerId, estimateId) {
  return withTransaction(async (tx) => {
    const rows = await tx.sql(
      "SELECT id, doc_number FROM estimates WHERE id = $1 AND owner_id = $2 FOR UPDATE",
      [estimateId, ownerId],
    );
    if (!rows[0]) return null;
    const linked = await tx.sql("SELECT id FROM invoices WHERE estimate_id = $1 AND owner_id = $2", [
      estimateId,
      ownerId,
    ]);
    await tx.sql("DELETE FROM estimates WHERE id = $1 AND owner_id = $2", [estimateId, ownerId]);
    return {
      id: asInt(rows[0].id),
      doc_number: asInt(rows[0].doc_number),
      invoice_id: linked[0] ? asInt(linked[0].id) : null,
    };
  });
}

// Lets the owner move a quote to any valid stage by hand.
export async function setEstimateStatus(ownerId, estimateId, status) {
  const next = typeof status === "string" ? status.trim().toLowerCase() : "";
  if (!ESTIMATE_STATUSES.includes(next)) {
    throw badRequest("Choose a valid stage.");
  }
  const outcome = await withTransaction(async (tx) => {
    const rows = await tx.sql("SELECT id, status FROM estimates WHERE id = $1 AND owner_id = $2 FOR UPDATE", [
      estimateId,
      ownerId,
    ]);
    if (!rows[0]) return { missing: true };
    const current = rows[0].status;
    if (current === next) return { ok: true };
    const linked = await tx.sql("SELECT id FROM invoices WHERE estimate_id = $1 AND owner_id = $2", [
      estimateId,
      ownerId,
    ]);
    const hasInvoice = Boolean(linked[0]);
    if (next === "invoiced" && !hasInvoice) {
      return { error: "To mark this quote Invoiced, turn an accepted estimate into an invoice." };
    }
    if (current === "invoiced" && hasInvoice) {
      return { error: "This estimate already has an invoice, so it stays Invoiced." };
    }
    await tx.sql(
      `UPDATE estimates
       SET status = $3,
           sent_at = CASE WHEN $3 IN ('sent', 'changes_requested', 'accepted', 'declined') THEN COALESCE(sent_at, NOW()) ELSE sent_at END,
           approved_at = CASE WHEN $3 = 'accepted' THEN COALESCE(approved_at, NOW()) ELSE approved_at END,
           declined_at = CASE WHEN $3 = 'declined' THEN COALESCE(declined_at, NOW()) ELSE declined_at END,
           change_requested_at = CASE WHEN $3 = 'changes_requested' THEN COALESCE(change_requested_at, NOW()) ELSE change_requested_at END,
           updated_at = NOW()
       WHERE id = $1 AND owner_id = $2`,
      [estimateId, ownerId, next],
    );
    return { ok: true };
  });
  if (outcome.missing) return null;
  if (outcome.error) throw badRequest(outcome.error);
  return getEstimateForOwner(ownerId, estimateId);
}
