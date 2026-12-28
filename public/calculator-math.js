export function roundMoney(x) {
  return Math.round((Number(x) + Number.EPSILON) * 100) / 100;
}

export function moneyText(n) {
  const v = roundMoney(n);
  const sign = v < 0 ? "-" : "";
  return sign + Math.abs(v).toFixed(2);
}

export function qtyText(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0";
  let s = String(Math.round(v * 1000) / 1000);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

export function plural(qty, one, many) {
  return Number(qty) === 1 ? one : many;
}

export function parseField(raw, kind) {
  const text = String(raw == null ? "" : raw).trim();
  if (!text) return { empty: true, value: 0 };
  let s = text;
  if (s.startsWith("$")) s = s.slice(1).trim();
  s = s.replace(/,/g, "");
  if (!/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.$/.test(s)) return { error: "Enter a number." };
  const value = Number(s);
  if (!Number.isFinite(value)) return { error: "Enter a number." };
  if (value < 0) return { error: "Enter 0 or more." };
  if (kind === "whole" && !Number.isInteger(value)) return { error: "Enter a whole number." };
  const decimals = (s.split(".")[1] || "").length;
  if (kind !== "money" && kind !== "whole" && decimals > 3) return { error: "Use up to 3 decimal places." };
  return { empty: false, value };
}

function num(values, id, fallback = 0) {
  const parsed = values[id];
  if (parsed == null || parsed === "") return fallback;
  if (typeof parsed === "number") return parsed;
  const p = parseField(parsed, "decimal");
  return p.error ? fallback : p.value;
}

function text(values, id) {
  return String(values[id] == null ? "" : values[id]).trim();
}

function line(description, qty, unit, price) {
  return {
    description: String(description).slice(0, 200),
    qty: qtyText(qty).slice(0, 16),
    unit: String(unit).slice(0, 24),
    price: moneyText(price),
  };
}

function amount(qty, price) {
  return roundMoney(qty * price);
}

export const EXCLUSIONS = {
  "pressure-washing": "Excludes rust stain removal, sealing, gutter brightening, and moving vehicles or patio furniture unless listed.",
  cleaning: "Excludes carpet shampooing, exterior windows, biohazard or heavy hoarding conditions, and laundry unless listed.",
  landscaping: "Excludes irrigation head repairs, tree removal, or back fence-line clearing unless added.",
  painting: "Excludes drywall repair beyond nail holes, wallpaper removal, lead-safe work on pre-1978 homes unless listed, and moving heavy furniture.",
  handyman: "Excludes painting patched areas, electrical circuit changes, and repairs found behind walls unless added.",
  "window-cleaning": "Excludes hard water stain removal, screens, and tracks and sills unless listed.",
};

export function computePressureWashing(v) {
  const surfaces = [
    ["pw-driveway-area", "pw-driveway-rate", "Driveway"],
    ["pw-walks-area", "pw-walks-rate", "Walkways, patio, and porch"],
    ["pw-siding-area", "pw-siding-rate", "House wash, siding"],
    ["pw-fence-area", "pw-fence-rate", "Fence or deck"],
    ["pw-other-area", "pw-other-rate", text(v, "pw-other-name") || "Other surface"],
  ];
  const lines = [];
  const breakdown = [];
  let anyQty = false;
  for (const [areaId, rateId, label] of surfaces) {
    const area = num(v, areaId);
    if (area > 0) anyQty = true;
    const rate = num(v, rateId);
    const amt = area > 0 ? amount(area, rate) : 0;
    if (amt > 0) {
      breakdown.push({ label, amount: amt });
      lines.push(line(label, area, "sq ft", rate));
    }
  }
  const extras = [
    ["pw-stain-qty", "pw-stain-price", "Oil or rust stain treatment", "area"],
    ["pw-seal-area", "pw-seal-rate", "Sealing", "sq ft"],
    ["pw-gutter-ft", "pw-gutter-rate", "Gutter brightening", "linear ft"],
    ["pw-addon-qty", "pw-addon-price", text(v, "pw-addon-name") || "Other add-on", "each"],
  ];
  for (const [qtyId, priceId, label, unit] of extras) {
    const qty = num(v, qtyId);
    if (qty > 0) anyQty = true;
    const price = num(v, priceId);
    const amt = qty > 0 ? amount(qty, price) : 0;
    if (amt > 0) {
      breakdown.push({ label, amount: amt });
      lines.push(line(label, qty, unit, price));
    }
  }
  if (!anyQty) return { empty: true };
  const calculated = roundMoney(breakdown.reduce((s, r) => s + r.amount, 0));
  const minimum = num(v, "pw-minimum");
  let adjustment = 0;
  let finalPrice = calculated;
  if (minimum > calculated) {
    adjustment = roundMoney(minimum - calculated);
    finalPrice = roundMoney(minimum);
    lines.push(line("Minimum charge adjustment", 1, "job", adjustment));
  }
  return { calculated, adjustment, finalPrice, breakdown, lines, trade: "pressure-washing", exclusionKey: "pressure-washing" };
}

export function computeHouseCleaning(v) {
  const hours = num(v, "hc-hours");
  if (!(hours > 0)) return { empty: true, message: "Enter the hours for one visit." };
  const cleaners = num(v, "hc-cleaners", 1);
  const visits = num(v, "hc-visits", 1);
  const laborRate = num(v, "hc-labor-rate");
  const overheadRate = num(v, "hc-overhead-rate");
  const supplies = roundMoney(num(v, "hc-supplies"));
  const personHours = hours * cleaners;
  const labor = amount(personHours, laborRate);
  const overhead = amount(personHours, overheadRate);
  const base = roundMoney(labor + overhead + supplies);
  const minimum = num(v, "hc-minimum");
  const minApplied = minimum > base;
  const charged = minApplied ? roundMoney(minimum) : base;
  const cleaningTotal = roundMoney(charged * visits);
  const type = text(v, "hc-type") || "Standard clean";
  const addons = [
    ["hc-oven-qty", "hc-oven-price", "Inside oven", "each", "each"],
    ["hc-fridge-qty", "hc-fridge-price", "Inside refrigerator", "each", "each"],
    ["hc-windows-qty", "hc-windows-price", "Interior windows", "window", "windows"],
    ["hc-cabinets-qty", "hc-cabinets-price", "Inside cabinets", "each", "each"],
    ["hc-laundry-qty", "hc-laundry-price", "Laundry", "load", "loads"],
    ["hc-addon-qty", "hc-addon-price", text(v, "hc-addon-name") || "Other add-on", "each", "each"],
  ];
  const addonLines = [];
  let addonTotal = 0;
  for (const [qtyId, priceId, label, one, many] of addons) {
    const qty = num(v, qtyId);
    const price = num(v, priceId);
    const amt = qty > 0 ? amount(qty, price) : 0;
    if (amt > 0) {
      addonTotal = roundMoney(addonTotal + amt);
      addonLines.push({ label, amount: amt, item: line(label, qty, plural(qty, one, many), price) });
    }
  }
  const lines = [];
  if (minApplied) {
    lines.push(line(`${type} (minimum charge per visit)`, visits, plural(visits, "visit", "visits"), minimum));
  } else {
    if (labor > 0) lines.push(line(`${type}, labor`, personHours * visits, "hrs", laborRate));
    if (overhead > 0) lines.push(line("Overhead", personHours * visits, "hrs", overheadRate));
    if (supplies > 0) lines.push(line("Supplies and travel", visits, plural(visits, "visit", "visits"), supplies));
  }
  for (const a of addonLines) lines.push(a.item);
  const finalPrice = roundMoney(cleaningTotal + addonTotal);
  return {
    labor, overhead, supplies, base, charged, visits, cleaningTotal, addonTotal, finalPrice,
    minApplied, lines, trade: "cleaning", exclusionKey: "cleaning",
    breakdown: [
      { label: "Labor", amount: labor },
      { label: "Overhead", amount: overhead },
      { label: "Supplies and travel", amount: supplies },
      { label: minApplied ? "Price per visit (Minimum charge applied)" : "Price per visit", amount: charged },
      { label: "Visits", amount: visits, plain: true },
      { label: "Cleaning total", amount: cleaningTotal },
      { label: "Add-ons", amount: addonTotal },
    ],
  };
}

export function computeLawnCare(v) {
  const rows = [
    ["lc-mow-visits", "lc-mow-price", "Mowing", "visit", "visits"],
    ["lc-edge-qty", "lc-edge-price", "Edging and trimming", "visit", "visits"],
    ["lc-blow-qty", "lc-blow-price", "Blowing clippings off hard surfaces", "visit", "visits"],
    ["lc-leaf-qty", "lc-leaf-price", "Leaf cleanup", "visit", "visits"],
    ["lc-seasonal-qty", "lc-seasonal-price", "Seasonal cleanup", "each", "each"],
    ["lc-hedge-qty", "lc-hedge-price", "Hedge trimming", "each", "each"],
    ["lc-treatment-qty", "lc-treatment-price", "Fertilizer or weed treatment", "application", "applications"],
    ["lc-other-qty", "lc-other-price", text(v, "lc-other-name") || "Other service", "each", "each"],
  ];
  const breakdown = [];
  const lines = [];
  let anyQty = false;
  for (const [qtyId, priceId, label, one, many] of rows) {
    const qty = num(v, qtyId, qtyId === "lc-mow-visits" ? 1 : 0);
    if (qty > 0) anyQty = true;
    const price = num(v, priceId);
    const amt = qty > 0 ? amount(qty, price) : 0;
    if (amt > 0) {
      breakdown.push({ label, amount: amt });
      lines.push(line(label, qty, plural(qty, one, many), price));
    }
  }
  if (!anyQty) return { empty: true };
  const calculated = roundMoney(breakdown.reduce((s, r) => s + r.amount, 0));
  const minimum = num(v, "lc-minimum");
  let adjustment = 0;
  let finalPrice = calculated;
  if (minimum > calculated) {
    adjustment = roundMoney(minimum - calculated);
    finalPrice = roundMoney(minimum);
    lines.push(line("Minimum charge adjustment", 1, "job", adjustment));
  }
  return { calculated, adjustment, finalPrice, breakdown, lines, trade: "landscaping", exclusionKey: "landscaping" };
}

export function computePainting(v) {
  const prep = num(v, "pt-prep-hours");
  const paint = num(v, "pt-paint-hours");
  const materials = roundMoney(num(v, "pt-materials"));
  const totalHours = prep + paint;
  if (!(totalHours > 0) && !(materials > 0)) return { empty: true };
  const laborRate = num(v, "pt-labor-rate");
  const overheadRate = num(v, "pt-overhead-rate");
  const marginPct = num(v, "pt-margin");
  const prepLabor = amount(prep, laborRate);
  const paintingLabor = amount(paint, laborRate);
  const overhead = amount(totalHours, overheadRate);
  const subtotal = roundMoney(materials + prepLabor + paintingLabor + overhead);
  const margin = roundMoney(subtotal * marginPct / 100);
  const finalPrice = roundMoney(subtotal + margin);
  let laborDiff = 0;
  const separate = v["pt-margin-separate"] === true || v["pt-margin-separate"] === "on" || v["pt-margin-separate"] === "1";
  const lines = [];
  if (separate || margin === 0 || !(totalHours > 0)) {
    if (prep > 0 && prepLabor > 0) lines.push(line("Prep labor", prep, "hrs", laborRate));
    if (paint > 0 && paintingLabor > 0) lines.push(line("Painting labor", paint, "hrs", laborRate));
  } else {
    const laborLineRate = roundMoney((prepLabor + paintingLabor + margin) / totalHours);
    if (prep > 0) lines.push(line("Prep labor", prep, "hrs", laborLineRate));
    if (paint > 0) lines.push(line("Painting labor", paint, "hrs", laborLineRate));
    const laborLinesTotal = roundMoney((prep > 0 ? amount(prep, laborLineRate) : 0) + (paint > 0 ? amount(paint, laborLineRate) : 0));
    laborDiff = roundMoney((prepLabor + paintingLabor + margin) - laborLinesTotal);
  }
  if (overhead > 0) lines.push(line("Overhead", totalHours, "hrs", overheadRate));
  if (materials > 0) lines.push(line("Paint and materials", 1, "lot", materials));
  if (laborDiff !== 0) lines.push(line("Labor adjustment", 1, "lot", laborDiff));
  if (margin > 0 && (separate || !(totalHours > 0))) lines.push(line("Margin", 1, "lot", margin));
  return {
    materials, prepLabor, paintingLabor, overhead, subtotal, margin, finalPrice, lines,
    trade: "painting", exclusionKey: "painting",
    breakdown: [
      { label: "Materials", amount: materials },
      { label: "Prep labor", amount: prepLabor },
      { label: "Painting labor", amount: paintingLabor },
      { label: "Overhead", amount: overhead },
      { label: "Subtotal", amount: subtotal },
      { label: "Margin", amount: margin },
    ],
  };
}

export function computeHandyman(v) {
  const mode = text(v, "hm-mode") || "flat";
  const trip = roundMoney(num(v, "hm-trip"));
  const materials = roundMoney(num(v, "hm-materials"));
  const lines = [];
  const breakdown = [];
  let labor = 0;
  if (trip > 0) lines.push(line("Trip / service call", 1, "job", trip));
  if (mode === "hourly") {
    const hours = num(v, "hm-hours");
    if (!(hours > 0)) return { empty: true };
    const rate = num(v, "hm-hourly-rate");
    labor = amount(hours, rate);
    if (labor > 0) lines.push(line("Labor", hours, "hrs", rate));
    breakdown.push({ label: "Labor", amount: labor });
  } else {
    const tasks = Array.isArray(v.tasks) ? v.tasks : [];
    for (const task of tasks) {
      const name = String(task.name || "").trim();
      const qty = Number(task.qty);
      const price = Number(task.price);
      if (!name && !(qty > 0 && Number.isFinite(price) && task.price !== "" && task.price != null)) continue;
      if (!name) continue;
      if (!(qty > 0)) continue;
      const amt = amount(qty, price || 0);
      if (amt > 0) {
        labor = roundMoney(labor + amt);
        lines.push(line(name, qty, "each", price));
      }
    }
    breakdown.push({ label: "Tasks", amount: labor });
    const ignored = tasks.every((task) => {
      const name = String(task.name || "").trim();
      const priceEmpty = task.price === "" || task.price == null || task.priceEmpty === true;
      return !name && priceEmpty;
    });
    if (ignored && trip === 0 && materials === 0) return { empty: true };
  }
  if (materials > 0) lines.push(line("Materials", 1, "lot", materials));
  breakdown.push({ label: "Trip / service call", amount: trip });
  breakdown.push({ label: "Materials", amount: materials });
  const calculated = roundMoney(labor + trip + materials);
  const minimum = num(v, "hm-minimum");
  let adjustment = 0;
  let finalPrice = calculated;
  if (minimum > calculated) {
    adjustment = roundMoney(minimum - calculated);
    finalPrice = roundMoney(minimum);
    lines.push(line("Minimum charge adjustment", 1, "job", adjustment));
  }
  return { calculated, adjustment, finalPrice, breakdown, lines, trade: "handyman", exclusionKey: "handyman" };
}

export function computeWindowCleaning(v) {
  const unit = text(v, "wc-unit") === "windows" ? "windows" : "panes";
  const one = unit === "windows" ? "window" : "pane";
  const rows = [
    ["wc-exterior-count", "wc-exterior-rate", "Exterior window cleaning", true],
    ["wc-interior-count", "wc-interior-rate", "Interior window cleaning", true],
    ["wc-hard-count", "wc-hard-rate", "Hard-to-reach extra", true],
    ["wc-screens-qty", "wc-screens-price", "Screens", false, "screen", "screens"],
    ["wc-tracks-qty", "wc-tracks-price", "Tracks and sills", false, "window", "windows"],
    ["wc-stain-qty", "wc-stain-price", "Hard water stain removal", true],
    ["wc-other-qty", "wc-other-price", text(v, "wc-other-name") || "Other extra", false, "each", "each"],
  ];
  const breakdown = [];
  const lines = [];
  let anyQty = false;
  for (const row of rows) {
    const qty = num(v, row[0]);
    if (qty > 0) anyQty = true;
    const price = num(v, row[1]);
    const amt = qty > 0 ? amount(qty, price) : 0;
    if (amt > 0) {
      const u = row[3] ? plural(qty, one, unit) : plural(qty, row[4], row[5]);
      breakdown.push({ label: row[2], amount: amt });
      lines.push(line(row[2], qty, u, price));
    }
  }
  if (!anyQty) return { empty: true };
  const calculated = roundMoney(breakdown.reduce((s, r) => s + r.amount, 0));
  const minimum = num(v, "wc-minimum");
  let adjustment = 0;
  let finalPrice = calculated;
  if (minimum > calculated) {
    adjustment = roundMoney(minimum - calculated);
    finalPrice = roundMoney(minimum);
    lines.push(line("Minimum charge adjustment", 1, "job", adjustment));
  }
  return { calculated, adjustment, finalPrice, breakdown, lines, trade: "cleaning", exclusionKey: "window-cleaning" };
}

export function computeCalculator(slug, values) {
  if (slug === "pressure-washing") return computePressureWashing(values);
  if (slug === "house-cleaning") return computeHouseCleaning(values);
  if (slug === "lawn-care") return computeLawnCare(values);
  if (slug === "painting") return computePainting(values);
  if (slug === "handyman") return computeHandyman(values);
  if (slug === "window-cleaning") return computeWindowCleaning(values);
  return { empty: true };
}

export function buildGeneratorDraft(result, existing) {
  const valid = existing && existing.v === 1 && Array.isArray(existing.items);
  const sameTrade = valid && existing.trade === result.trade;
  const notIncluded = sameTrade && String(existing.notIncluded || "").trim()
    ? existing.notIncluded
    : (EXCLUSIONS[result.exclusionKey] || "");
  const depositPercent = sameTrade ? String(existing.depositPercent || "") : "";
  return {
    v: 1,
    trade: result.trade,
    businessName: valid ? String(existing.businessName || "") : "",
    items: result.lines,
    notIncluded,
    depositPercent,
    sample: false,
  };
}

export function isOwnerDraft(draft) {
  if (!draft || draft.v !== 1 || draft.sample !== false || !Array.isArray(draft.items)) return false;
  return draft.items.some((item) => String(item && item.description || "").trim() || String(item && item.price || "").trim());
}
