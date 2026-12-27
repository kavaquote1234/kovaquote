// Exact integer-cent money math. All totals are computed server-side.
// Quantities are stored as integer thousandths (e.g. 1.5 -> 1500).
// Tax rates are stored as integer thousandths of a percent (e.g. 8.875% -> 8875).

export const MAX_CENTS = 100_000_000_00; // $100,000,000.00
export const MAX_QTY_THOUSANDTHS = 100_000_000; // 100,000.000
export const MAX_TAX_BPS = 50000; // 50.000%

/**
 * Parse a dollar amount string or number into exact integer cents.
 * Uses decimal string parsing to avoid IEEE-754 floating-point drift.
 */
export function parseMoneyToCents(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  let str = typeof raw === "number" ? String(raw) : String(raw);
  str = str.trim().replace(/[$,\s]/g, "");
  if (str === "") return 0;
  if (!/^\d+(?:\.\d+)?$/.test(str)) {
    throw new Error("Price must be a non-negative number (e.g. 125.00).");
  }
  const [wholePart, fracPart = ""] = str.split(".");
  // Round half-away-from-zero if more than 2 decimal places were typed
  const padded = (fracPart + "000").slice(0, 3);
  let cents = BigInt(wholePart) * 100n + BigInt(padded.slice(0, 2));
  if (Number(padded[2]) >= 5) {
    cents += 1n;
  }
  if (cents < 0n || cents > BigInt(MAX_CENTS)) {
    throw new Error("Price is out of allowed range.");
  }
  return Number(cents);
}

export function parseDiscountToCents(raw) {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "object") {
    const err = new Error("Please send text in a plain text format.");
    err.statusCode = 400;
    throw err;
  }
  const str = String(raw).trim();
  if (str === "") return 0;
  if (str.startsWith("-") || str.includes("-")) {
    throw new Error("Discount cannot be negative.");
  }
  try {
    return parseMoneyToCents(str);
  } catch {
    throw new Error("Discount must be a dollar amount.");
  }
}

export function parseDepositToCents(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "object") {
    const err = new Error("Please send text in a plain text format.");
    err.statusCode = 400;
    throw err;
  }
  const str = String(raw).trim();
  if (str === "") return null;
  if (str.startsWith("-") || str.includes("-")) {
    throw new Error("Deposit cannot be negative.");
  }
  let cents;
  try {
    cents = parseMoneyToCents(str);
  } catch {
    throw new Error("Deposit must be a dollar amount.");
  }
  if (cents < 0) throw new Error("Deposit cannot be negative.");
  if (cents === 0) return null;
  return cents;
}

/**
 * Parse a quantity string or number into exact integer thousandths.
 */
export function parseQtyToThousandths(raw) {
  if (raw === null || raw === undefined || raw === "") return 1000;
  let str = typeof raw === "number" ? String(raw) : String(raw);
  str = str.trim().replace(/[,\s]/g, "");
  if (str === "") return 1000;
  if (!/^\d+(?:\.\d+)?$/.test(str)) {
    throw new Error("Quantity must be a positive number.");
  }
  const [wholePart, fracPart = ""] = str.split(".");
  const padded = (fracPart + "0000").slice(0, 4);
  let thousandths = BigInt(wholePart) * 1000n + BigInt(padded.slice(0, 3));
  if (Number(padded[3]) >= 5) {
    thousandths += 1n;
  }
  if (thousandths <= 0n || thousandths > BigInt(MAX_QTY_THOUSANDTHS)) {
    throw new Error("Quantity must be greater than zero.");
  }
  return Number(thousandths);
}

/**
 * Parse a tax percentage (e.g. "7.25" or 7.25) into integer basis points (725).
 */
export function parseTaxPercentToBps(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  let str = typeof raw === "number" ? String(raw) : String(raw);
  str = str.trim().replace(/[%\s]/g, "");
  if (str === "") return 0;
  if (!/^\d+(?:\.\d+)?$/.test(str)) {
    throw new Error("Tax rate must be a non-negative percentage (e.g. 7.25).");
  }
  const [wholePart, fracPart = ""] = str.split(".");
  // Keep three decimal places (thousandths of a percent). A fourth digit rounds half up.
  const padded = (fracPart + "0000").slice(0, 4);
  let bps = BigInt(wholePart) * 1000n + BigInt(padded.slice(0, 3));
  if (Number(padded[3]) >= 5) {
    bps += 1n;
  }
  if (bps < 0n || bps > BigInt(MAX_TAX_BPS)) {
    throw new Error("Tax rate must be between 0% and 50%.");
  }
  return Number(bps);
}

/**
 * Exact integer line total in cents with half-away-from-zero rounding.
 */
export function computeLineTotalCents(qtyThousandths, unitPriceCents) {
  if (!Number.isInteger(qtyThousandths) || qtyThousandths <= 0) {
    throw new Error("Invalid quantity thousandths.");
  }
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
    throw new Error("Invalid unit price cents.");
  }
  const numerator = BigInt(qtyThousandths) * BigInt(unitPriceCents);
  return Number((numerator + 500n) / 1000n);
}

/**
 * Compute line totals, subtotal, tax, and grand total in integer cents.
 */
export function computeDocumentTotals(items, taxRateBps = 0, discountCents = 0) {
  if (!Number.isInteger(taxRateBps) || taxRateBps < 0 || taxRateBps > MAX_TAX_BPS) {
    throw new Error("Invalid tax rate basis points.");
  }
  if (!Number.isInteger(discountCents) || discountCents < 0) {
    throw new Error("Invalid discount cents.");
  }
  let subtotalCents = 0n;
  const computedItems = items.map((item) => {
    const lineTotalCents = computeLineTotalCents(item.qty_thousandths, item.unit_price_cents);
    subtotalCents += BigInt(lineTotalCents);
    return {
      ...item,
      line_total_cents: lineTotalCents,
    };
  });
  const safeDiscount = Math.min(discountCents, Number(subtotalCents));
  const taxableCents = subtotalCents - BigInt(safeDiscount);
  const taxCents = Number((taxableCents * BigInt(taxRateBps) + 50000n) / 100000n);
  const totalCents = Number(taxableCents) + taxCents;
  return {
    items: computedItems,
    subtotal_cents: Number(subtotalCents),
    discount_cents: safeDiscount,
    tax_rate_bps: taxRateBps,
    tax_cents: taxCents,
    total_cents: totalCents,
  };
}

export function formatCents(cents) {
  const safe = Number.isInteger(cents) ? cents : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const dollars = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, "0");
  const withCommas = String(dollars).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}$${withCommas}.${rem}`;
}

export function formatCentsPlain(cents) {
  const safe = Number.isInteger(cents) ? cents : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const dollars = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${dollars}.${rem}`;
}

export function formatQty(thousandths) {
  const safe = Number.isInteger(thousandths) ? thousandths : 1000;
  const whole = Math.floor(safe / 1000);
  const frac = safe % 1000;
  if (frac === 0) return String(whole);
  const fracStr = String(frac).padStart(3, "0").replace(/0+$/, "");
  return `${whole}.${fracStr}`;
}

export function formatTaxPercent(bps) {
  if (!bps) return "0";
  const whole = Math.floor(bps / 1000);
  const frac = bps % 1000;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(3, "0").replace(/0+$/, "")}`;
}

/**
 * Quantity wording that uses the line's own unit.
 * Never substitutes "job" when the unit is something else, or when no unit was entered.
 */
export function formatQuantityLabel(thousandths, unit) {
  const qty = formatQty(thousandths);
  const cleanUnit = typeof unit === "string" ? unit.trim() : "";
  if (!cleanUnit) return qty;
  return `${qty} ${cleanUnit}`;
}
