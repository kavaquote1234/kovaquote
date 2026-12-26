import { formatCents, formatQuantityLabel, formatTaxPercent } from "./money.js";

export const DEFAULT_ACKNOWLEDGMENT_TEXT =
  "By signing, I confirm I understand and approve the services included, the scope, and the pricing shown above. I understand I am not being charged anything at this time.";

export const MAX_SIGNATURE_DATA_URI_LENGTH = 120_000;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function parseBoolFlag(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  if (Array.isArray(value)) {
    // Hidden input "0" followed by checkbox "1" sends ["0", "1"] when checked.
    return parseBoolFlag(value[value.length - 1], fallback);
  }
  if (typeof value === "boolean") return value;
  const s = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(s)) return true;
  if (["0", "false", "no", "off"].includes(s)) return false;
  return fallback;
}

export function validateSignatureDataUri(raw) {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") {
    const err = new Error("Please provide a valid drawn signature image.");
    err.statusCode = 400;
    throw err;
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_SIGNATURE_DATA_URI_LENGTH) {
    const err = new Error("Drawn signature is too large. Please clear and draw a simpler signature.");
    err.statusCode = 400;
    throw err;
  }
  const prefix = "data:image/png;base64,";
  if (!trimmed.startsWith(prefix)) {
    const err = new Error("Drawn signature must be a PNG image.");
    err.statusCode = 400;
    throw err;
  }
  const b64 = trimmed.slice(prefix.length);
  if (!b64 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) {
    const err = new Error("Drawn signature image data is invalid.");
    err.statusCode = 400;
    throw err;
  }
  const decoded = Buffer.from(b64, "base64");
  if (decoded.length < 16 || !decoded.subarray(0, 8).equals(PNG_MAGIC)) {
    const err = new Error("Drawn signature image is not a valid PNG.");
    err.statusCode = 400;
    throw err;
  }
  return trimmed;
}

function normalizeItem(it) {
  return {
    description: String(it?.description || "").trim(),
    qty_thousandths: Number(it?.qty_thousandths || 0),
    unit: String(it?.unit || "").trim(),
    unit_price_cents: Number(it?.unit_price_cents || 0),
    line_total_cents: Number(it?.line_total_cents || 0),
  };
}

function itemExactKey(it) {
  return [it.description, it.qty_thousandths, it.unit, it.unit_price_cents, it.line_total_cents].join("\u001f");
}

function itemDescKey(it) {
  return it.description.toLowerCase();
}

export function computeEstimateDiff(previousSnapshot, currentEstimate) {
  const prev = previousSnapshot || {};
  const curr = currentEstimate || {};
  const prevItems = (prev.items || []).map(normalizeItem);
  const currItems = (curr.items || []).map(normalizeItem);

  const prevMatched = new Array(prevItems.length).fill(false);
  const currMatched = new Array(currItems.length).fill(false);

  // Pass 1: exact item matches (unchanged).
  for (let i = 0; i < prevItems.length; i++) {
    const key = itemExactKey(prevItems[i]);
    for (let j = 0; j < currItems.length; j++) {
      if (!currMatched[j] && itemExactKey(currItems[j]) === key) {
        prevMatched[i] = true;
        currMatched[j] = true;
        break;
      }
    }
  }

  // Pass 2: match remaining items by description (case-insensitive) to detect edits.
  const edited = [];
  for (let i = 0; i < prevItems.length; i++) {
    if (prevMatched[i]) continue;
    const dKey = itemDescKey(prevItems[i]);
    if (!dKey) continue;
    for (let j = 0; j < currItems.length; j++) {
      if (!currMatched[j] && itemDescKey(currItems[j]) === dKey) {
        prevMatched[i] = true;
        currMatched[j] = true;
        edited.push({
          description: currItems[j].description,
          before: prevItems[i],
          after: currItems[j],
        });
        break;
      }
    }
  }

  // Pass 3: remaining unmatched previous items are removed; remaining current items are added.
  const removed = [];
  for (let i = 0; i < prevItems.length; i++) {
    if (!prevMatched[i]) removed.push(prevItems[i]);
  }
  const added = [];
  for (let j = 0; j < currItems.length; j++) {
    if (!currMatched[j]) added.push(currItems[j]);
  }

  const fieldChanges = [];
  const checkField = (field, label, beforeVal, afterVal) => {
    const b = String(beforeVal ?? "").trim();
    const a = String(afterVal ?? "").trim();
    if (b !== a) {
      fieldChanges.push({ field, label, before: b, after: a });
    }
  };
  checkField("job_title", "Service", prev.job_title, curr.job_title);
  checkField("customer_name", "Customer", prev.customer_name, curr.customer_name);
  checkField("job_site", "Job site", prev.job_site, curr.job_site);
  checkField("not_included", "Not included", prev.not_included, curr.not_included);
  checkField("valid_until", "Valid until", prev.valid_until, curr.valid_until);
  if (Number(prev.tax_rate_bps || 0) !== Number(curr.tax_rate_bps || 0)) {
    fieldChanges.push({
      field: "tax_rate_bps",
      label: "Tax rate",
      before: `${formatTaxPercent(prev.tax_rate_bps || 0)}%`,
      after: `${formatTaxPercent(curr.tax_rate_bps || 0)}%`,
    });
  }
  if ((prev.deposit_cents ?? null) !== (curr.deposit_cents ?? null)) {
    fieldChanges.push({
      field: "deposit_cents",
      label: "Deposit",
      before: prev.deposit_cents ? formatCents(prev.deposit_cents) : "None",
      after: curr.deposit_cents ? formatCents(curr.deposit_cents) : "None",
    });
  }

  const previousTotal = Number(prev.total_cents || 0);
  const newTotal = Number(curr.total_cents || 0);
  const deltaCents = newTotal - previousTotal;

  return {
    added,
    removed,
    edited,
    field_changes: fieldChanges,
    previous_subtotal_cents: Number(prev.subtotal_cents || 0),
    new_subtotal_cents: Number(curr.subtotal_cents || 0),
    previous_tax_cents: Number(prev.tax_cents || 0),
    new_tax_cents: Number(curr.tax_cents || 0),
    previous_total_cents: previousTotal,
    new_total_cents: newTotal,
    delta_cents: deltaCents,
    has_changes:
      added.length > 0 ||
      removed.length > 0 ||
      edited.length > 0 ||
      fieldChanges.length > 0 ||
      deltaCents !== 0,
  };
}

export function formatDeltaCents(deltaCents) {
  const n = Number(deltaCents || 0);
  if (n > 0) return `+${formatCents(n)}`;
  if (n < 0) return `-${formatCents(Math.abs(n))}`;
  return "$0.00";
}

export function formatDiffItemSummary(it) {
  const qty = formatQuantityLabel(it.qty_thousandths, it.unit);
  return `${qty} × ${formatCents(it.unit_price_cents)} = ${formatCents(it.line_total_cents)}`;
}
