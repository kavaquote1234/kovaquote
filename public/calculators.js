import {
  computeCalculator,
  buildGeneratorDraft,
  isOwnerDraft,
  parseField,
  moneyText,
  roundMoney,
} from "./calculator-math.js";

const root = document.getElementById("pricing-calculator");
if (root) start(root);

function start(root) {
  const slug = root.getAttribute("data-calculator");
  const form = document.getElementById("calc-form");
  const resultEl = document.getElementById("calc-result");
  const quote = document.getElementById("calc-quote");
  const confirmBox = document.getElementById("calc-confirm");
  const handoff = document.getElementById("calc-handoff");
  const more = root.querySelector("[data-calc-more]");
  const moreToggle = root.querySelector("[data-calc-more-toggle]");
  const storageKey = "kq_calc_" + slug;
  let lastResult = null;

  const LIMITS = {
    money: 1000000,
    area: 10000000,
    hours: 1000,
    count: 10000,
    percent: 100,
    gutter: 100000,
    taskQty: 1000,
  };

  function kindOf(id) {
    if (/-(rate|price|minimum|supplies|materials|trip)$/.test(id) || id === "hm-trip") return "money";
    if (id === "pt-margin") return "percent";
    if (/hours$/.test(id)) return "hours";
    if (id === "pw-gutter-ft") return "gutter";
    if (/area$/.test(id)) return "area";
    if (/^hm-task-\d+-qty$/.test(id)) return "taskQty";
    if (/-qty$/.test(id) || /-count$/.test(id) || id === "hc-cleaners" || id === "hc-visits" || id === "lc-mow-visits") return "count";
    return "text";
  }

  function wholeOf(id) {
    return /-(qty|count)$/.test(id) && id !== "pw-addon-qty" && id !== "lc-other-qty" && id !== "wc-other-qty" && !/^hm-task-/.test(id)
      || id === "hc-cleaners" || id === "hc-visits" || id === "lc-mow-visits" || id === "pw-stain-qty";
  }

  function setError(id, message) {
    const el = document.getElementById(id);
    const err = document.getElementById(id + "-error");
    if (!el) return;
    if (message) {
      el.setAttribute("aria-invalid", "true");
      if (err) {
        err.hidden = false;
        err.textContent = message;
      }
    } else {
      el.removeAttribute("aria-invalid");
      if (err) {
        err.hidden = true;
        err.textContent = "";
      }
    }
  }

  function readNumber(id, errors) {
    const el = document.getElementById(id);
    if (!el) return 0;
    const kind = kindOf(id);
    if (kind === "text") return 0;
    const parsed = parseField(el.value, kind === "money" ? "money" : wholeOf(id) ? "whole" : "decimal");
    if (parsed.error) {
      errors[id] = parsed.error;
      return 0;
    }
    const max = LIMITS[kind] == null ? LIMITS.count : LIMITS[kind];
    if (!parsed.empty && parsed.value > max) {
      errors[id] = "Enter a smaller number.";
      return 0;
    }
    if (parsed.empty) return null;
    if (kind === "money") return roundMoney(parsed.value);
    return parsed.value;
  }

  function collect() {
    const errors = {};
    const values = {};
    const inputs = form.querySelectorAll("input, select");
    inputs.forEach((el) => {
      if (!el.id && el.type !== "radio") return;
      if (el.type === "radio") {
        if (el.checked) values[el.name] = el.value;
        return;
      }
      if (el.type === "checkbox") {
        values[el.id] = el.checked;
        return;
      }
      if (el.tagName === "SELECT" || kindOf(el.id) === "text") {
        values[el.id] = el.value;
        return;
      }
      const n = readNumber(el.id, errors);
      values[el.id] = n;
    });

    const tasks = [];
    if (slug === "handyman") {
      form.querySelectorAll("[data-task-row]").forEach((row) => {
        const n = row.getAttribute("data-task-row");
        const nameEl = document.getElementById("hm-task-" + n + "-name");
        const qtyEl = document.getElementById("hm-task-" + n + "-qty");
        const priceEl = document.getElementById("hm-task-" + n + "-price");
        const name = nameEl ? nameEl.value.trim() : "";
        const qtyRaw = qtyEl ? qtyEl.value : "1";
        const priceRaw = priceEl ? priceEl.value : "";
        const qtyParsed = parseField(qtyRaw, "decimal");
        const priceParsed = parseField(priceRaw, "money");
        let qty = 1;
        let price = 0;
        if (qtyParsed.error) errors["hm-task-" + n + "-qty"] = qtyParsed.error;
        else if (!qtyParsed.empty && qtyParsed.value > 1000) errors["hm-task-" + n + "-qty"] = "Enter a smaller number.";
        else qty = qtyParsed.empty ? 0 : qtyParsed.value;
        if (priceParsed.error) errors["hm-task-" + n + "-price"] = priceParsed.error;
        else if (!priceParsed.empty && priceParsed.value > 1000000) errors["hm-task-" + n + "-price"] = "Enter a smaller number.";
        else price = priceParsed.empty ? null : roundMoney(priceParsed.value);
        const qtyChanged = String(qtyRaw).trim() !== "" && String(qtyRaw).trim() !== "1";
        const priceFilled = String(priceRaw).trim() !== "";
        if (!name && (qtyChanged || priceFilled)) errors["hm-task-" + n + "-name"] = "Name this task.";
        if (name && qty > 0 && price == null) errors["hm-task-" + n + "-price"] = "Enter your rate.";
        tasks.push({ name, qty, price: price == null ? 0 : price, priceEmpty: price == null });
      });
      values.tasks = tasks;
    }
    requireRates(slug, values, errors);
    return { values, errors };
  }

  function qtyOf(values, id, fallback) {
    const v = values[id];
    if (v == null) return fallback;
    return Number(v) || 0;
  }

  function need(values, errors, qtyId, rateId, fallback) {
    if (qtyOf(values, qtyId, fallback || 0) > 0 && (values[rateId] == null || values[rateId] === "")) {
      errors[rateId] = "Enter your rate.";
    }
  }

  function requireRates(slug, values, errors) {
    if (slug === "pressure-washing") {
      need(values, errors, "pw-driveway-area", "pw-driveway-rate");
      need(values, errors, "pw-walks-area", "pw-walks-rate");
      need(values, errors, "pw-siding-area", "pw-siding-rate");
      need(values, errors, "pw-fence-area", "pw-fence-rate");
      need(values, errors, "pw-other-area", "pw-other-rate");
      need(values, errors, "pw-stain-qty", "pw-stain-price");
      need(values, errors, "pw-seal-area", "pw-seal-rate");
      need(values, errors, "pw-gutter-ft", "pw-gutter-rate");
      need(values, errors, "pw-addon-qty", "pw-addon-price");
    }
    if (slug === "house-cleaning") {
      if (qtyOf(values, "hc-hours", 0) > 0 && values["hc-labor-rate"] == null) errors["hc-labor-rate"] = "Enter your rate.";
      [["hc-oven-qty", "hc-oven-price"], ["hc-fridge-qty", "hc-fridge-price"], ["hc-windows-qty", "hc-windows-price"], ["hc-cabinets-qty", "hc-cabinets-price"], ["hc-laundry-qty", "hc-laundry-price"], ["hc-addon-qty", "hc-addon-price"]].forEach((pair) => need(values, errors, pair[0], pair[1]));
    }
    if (slug === "lawn-care") {
      need(values, errors, "lc-mow-visits", "lc-mow-price", 1);
      [["lc-edge-qty", "lc-edge-price"], ["lc-blow-qty", "lc-blow-price"], ["lc-leaf-qty", "lc-leaf-price"], ["lc-seasonal-qty", "lc-seasonal-price"], ["lc-hedge-qty", "lc-hedge-price"], ["lc-treatment-qty", "lc-treatment-price"], ["lc-other-qty", "lc-other-price"]].forEach((pair) => need(values, errors, pair[0], pair[1]));
    }
    if (slug === "painting") {
      const hours = qtyOf(values, "pt-prep-hours", 0) + qtyOf(values, "pt-paint-hours", 0);
      if (hours > 0 && values["pt-labor-rate"] == null) errors["pt-labor-rate"] = "Enter your rate.";
    }
    if (slug === "handyman") {
      const mode = values["hm-mode"] || "flat";
      if (mode === "hourly" && qtyOf(values, "hm-hours", 0) > 0 && values["hm-hourly-rate"] == null) errors["hm-hourly-rate"] = "Enter your rate.";
    }
    if (slug === "window-cleaning") {
      [["wc-exterior-count", "wc-exterior-rate"], ["wc-interior-count", "wc-interior-rate"], ["wc-hard-count", "wc-hard-rate"], ["wc-screens-qty", "wc-screens-price"], ["wc-tracks-qty", "wc-tracks-price"], ["wc-stain-qty", "wc-stain-price"], ["wc-other-qty", "wc-other-price"]].forEach((pair) => need(values, errors, pair[0], pair[1]));
    }
  }

  function money(n) {
    const v = Number(n) || 0;
    return (v < 0 ? "-$" : "$") + Math.abs(roundMoney(v)).toFixed(2);
  }

  function renderResult(result, errors) {
    form.querySelectorAll("input, select").forEach((el) => {
      if (el.id) setError(el.id, errors[el.id] || "");
    });
    const errorIds = Object.keys(errors);
    if (errorIds.length) {
      lastResult = null;
      resultEl.innerHTML = "<p>Fix the highlighted fields to see a price.</p>";
      setQuoteEnabled(false);
      revealErrors(errorIds);
      return;
    }
    if (!result || result.empty) {
      lastResult = null;
      const msg = result && result.message ? result.message : "Enter the job details and your rates to see a price.";
      resultEl.innerHTML = "<p>" + msg + "</p>";
      setQuoteEnabled(false);
      return;
    }
    lastResult = result;
    const rows = [];
    if (slug === "house-cleaning") {
      rows.push(["Labor", money(result.labor)]);
      rows.push(["Overhead", money(result.overhead)]);
      rows.push(["Supplies and travel", money(result.supplies)]);
      rows.push([result.minApplied ? "Price per visit (Minimum charge applied)" : "Price per visit", money(result.charged)]);
      rows.push(["Visits", String(result.visits)]);
      rows.push(["Cleaning total", money(result.cleaningTotal)]);
      rows.push(["Add-ons", money(result.addonTotal)]);
    } else if (slug === "painting") {
      (result.breakdown || []).forEach((row) => rows.push([row.label, money(row.amount)]));
    } else {
      (result.breakdown || []).forEach((row) => rows.push([row.label, money(row.amount)]));
      rows.push(["Calculated total", money(result.calculated)]);
      if (result.adjustment > 0) rows.push(["Minimum charge adjustment", money(result.adjustment)]);
    }
    rows.push(["Final price", money(result.finalPrice)]);
    resultEl.innerHTML = '<dl class="calc-breakdown">' + rows.map((row, i) => {
      const last = i === rows.length - 1 ? " calc-final" : "";
      return '<div class="' + last.trim() + '"><dt>' + escapeText(row[0]) + "</dt><dd>" + escapeText(row[1]) + "</dd></div>";
    }).join("") + "</dl>";
    setQuoteEnabled(result.finalPrice > 0);
  }

  function escapeText(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function revealErrors(ids) {
    if (!more) return;
    const hidden = ids.some((id) => more.contains(document.getElementById(id)));
    if (hidden) setMore(true);
  }

  function setQuoteEnabled(on) {
    if (on) {
      quote.removeAttribute("aria-disabled");
      quote.classList.remove("is-disabled");
    } else {
      quote.setAttribute("aria-disabled", "true");
      quote.classList.add("is-disabled");
    }
  }

  function formUntouched() {
    const fields = form.querySelectorAll("input, select");
    for (const el of fields) {
      if (el.type === "radio") continue;
      if (el.type === "checkbox") { if (el.checked) return false; continue; }
      const v = String(el.value || "").trim();
      const def = el.defaultValue == null ? "" : String(el.defaultValue).trim();
      if (el.tagName === "SELECT") {
        const selected = el.querySelector("option[selected]");
        const defSel = selected ? selected.value : (el.options[0] && el.options[0].value);
        if (v !== String(defSel || "")) return false;
        continue;
      }
      if (v !== def) return false;
    }
    const hourly = form.querySelector('input[name="hm-mode"][value="hourly"]');
    if (hourly && hourly.checked) return false;
    const windows = form.querySelector('input[name="wc-unit"][value="windows"]');
    if (windows && windows.checked) return false;
    return true;
  }

  function recalc() {
    const { values, errors } = collect();
    const numeric = {};
    Object.keys(values).forEach((k) => {
      numeric[k] = values[k] == null ? "" : values[k];
    });
    const result = computeCalculator(slug, numeric);
    if (formUntouched()) {
      renderResult({ empty: true }, {});
      saveInputs();
      return;
    }
    renderResult(result, errors);
    saveInputs();
  }

  function snapshot() {
    const data = { fields: {}, tasks: [] };
    form.querySelectorAll("input, select").forEach((el) => {
      if (el.type === "radio") {
        if (el.checked) data.fields[el.name] = el.value;
        return;
      }
      if (!el.id) return;
      data.fields[el.id] = el.type === "checkbox" ? el.checked : el.value;
    });
    return data;
  }

  function saveInputs() {
    try { localStorage.setItem(storageKey, JSON.stringify(snapshot())); } catch (e) {}
  }

  function restoreInputs() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(storageKey) || "null"); } catch (e) { data = null; }
    if (!data || !data.fields) return;
    if (slug === "handyman") ensureTaskRows(data.fields);
    Object.keys(data.fields).forEach((id) => {
      const value = data.fields[id];
      const radios = form.querySelectorAll('input[type="radio"][name="' + id + '"]');
      if (radios.length) {
        radios.forEach((r) => { r.checked = r.value === value; });
        return;
      }
      const el = document.getElementById(id);
      if (!el) return;
      if (el.type === "checkbox") el.checked = Boolean(value);
      else el.value = value == null ? "" : String(value);
    });
    syncMode();
    if (more && moreHasValue()) setMore(true);
  }

  function moreHasValue() {
    const fields = more.querySelectorAll("input, select");
    for (const el of fields) {
      if (el.type === "checkbox" && el.checked) return true;
      if (el.type === "checkbox") continue;
      const v = String(el.value || "").trim();
      if (!v) continue;
      if (v === "0" || v === "0.0") continue;
      return true;
    }
    return false;
  }

  function setMore(open) {
    if (!more || !moreToggle) return;
    more.hidden = !open;
    moreToggle.setAttribute("aria-expanded", open ? "true" : "false");
    moreToggle.textContent = open ? "Show fewer" : "Add more";
  }

  function syncMode() {
    if (slug !== "handyman") return;
    const hourly = form.querySelector('input[name="hm-mode"][value="hourly"]');
    const flatBox = form.querySelector("[data-hm-flat]");
    const hourlyBox = form.querySelector("[data-hm-hourly]");
    const isHourly = hourly && hourly.checked;
    if (flatBox) flatBox.hidden = Boolean(isHourly);
    if (hourlyBox) hourlyBox.hidden = !isHourly;
  }

  function taskCount() {
    return form.querySelectorAll("[data-task-row]").length;
  }

  function nextTaskNumber() {
    let max = 0;
    form.querySelectorAll("[data-task-row]").forEach((row) => {
      max = Math.max(max, Number(row.getAttribute("data-task-row")) || 0);
    });
    return max + 1;
  }

  function addTaskRow(n) {
    const wrap = document.getElementById("hm-tasks");
    if (!wrap || taskCount() >= 20) return;
    const row = document.createElement("div");
    row.className = "calc-task";
    row.setAttribute("data-task-row", String(n));
    row.innerHTML =
      '<div class="field calc-field"><label for="hm-task-' + n + '-name">Task</label><input id="hm-task-' + n + '-name" name="hm-task-' + n + '-name" type="text" maxlength="80" autocomplete="off" aria-describedby="hm-task-' + n + '-name-error"><p class="calc-error" id="hm-task-' + n + '-name-error" hidden></p></div>' +
      '<div class="calc-task-nums">' +
      '<div class="field calc-field"><label for="hm-task-' + n + '-qty">Quantity (each)</label><input id="hm-task-' + n + '-qty" name="hm-task-' + n + '-qty" type="text" inputmode="decimal" value="1" autocomplete="off" aria-describedby="hm-task-' + n + '-qty-error"><p class="calc-error" id="hm-task-' + n + '-qty-error" hidden></p></div>' +
      '<div class="field calc-field"><label for="hm-task-' + n + '-price">Your price per task ($ each)</label><input id="hm-task-' + n + '-price" name="hm-task-' + n + '-price" type="text" inputmode="decimal" placeholder="Your price" autocomplete="off" aria-describedby="hm-task-' + n + '-price-error"><p class="calc-error" id="hm-task-' + n + '-price-error" hidden></p></div>' +
      "</div>" +
      '<button type="button" class="btn btn-secondary calc-remove-task" data-remove-task>Remove</button>';
    wrap.appendChild(row);
  }

  function ensureTaskRows(fields) {
    let max = 3;
    Object.keys(fields).forEach((id) => {
      const m = id.match(/^hm-task-(\d+)-/);
      if (m) max = Math.max(max, Number(m[1]));
    });
    max = Math.min(max, 20);
    while (taskCount() < max) addTaskRow(nextTaskNumber());
  }

  function roundMoneyInputs() {
    form.querySelectorAll("input").forEach((el) => {
      if (!el.id || kindOf(el.id) !== "money") return;
      const parsed = parseField(el.value, "money");
      if (parsed.error || parsed.empty) return;
      el.value = moneyText(parsed.value);
    });
  }

  if (moreToggle) {
    moreToggle.addEventListener("click", () => {
      setMore(more.hidden);
    });
  }

  form.addEventListener("input", () => { syncMode(); recalc(); });
  form.addEventListener("change", () => { syncMode(); recalc(); });
  form.addEventListener("blur", (event) => {
    const el = event.target;
    if (el && el.id && kindOf(el.id) === "money") {
      const parsed = parseField(el.value, "money");
      if (!parsed.error && !parsed.empty) el.value = moneyText(parsed.value);
      recalc();
    }
  }, true);

  form.addEventListener("click", (event) => {
    const add = event.target.closest("#hm-add-task");
    if (add) {
      if (taskCount() < 20) addTaskRow(nextTaskNumber());
      recalc();
      return;
    }
    const remove = event.target.closest("[data-remove-task]");
    if (remove) {
      const rows = form.querySelectorAll("[data-task-row]");
      if (rows.length <= 1) return;
      remove.closest("[data-task-row]").remove();
      recalc();
    }
  });

  const clearBtn = document.getElementById("calc-clear");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      try { localStorage.removeItem(storageKey); } catch (e) {}
      form.reset();
      if (slug === "handyman") {
        const wrap = document.getElementById("hm-tasks");
        if (wrap) {
          wrap.innerHTML = "";
          addTaskRow(1); addTaskRow(2); addTaskRow(3);
        }
      }
      setMore(false);
      syncMode();
      hideConfirm();
      recalc();
    });
  }

  function cookieGet(name) {
    try {
      const parts = String(document.cookie || "").split(";");
      for (const part of parts) {
        const p = part.trim();
        if (p.indexOf(name + "=") === 0) return decodeURIComponent(p.slice(name.length + 1));
      }
    } catch (e) {}
    return "";
  }

  function cookieSet(name, value) {
    try {
      const encoded = encodeURIComponent(value);
      if (encoded.length > 3500) return false;
      document.cookie = name + "=" + encoded + "; Path=/; Max-Age=86400; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
      return cookieGet(name) === value;
    } catch (e) {
      return false;
    }
  }

  function storageWorks(kind) {
    try {
      const store = window[kind];
      const probe = "__kq_probe__";
      store.setItem(probe, "1");
      store.removeItem(probe);
      return true;
    } catch (e) {
      return false;
    }
  }

  function readDraft() {
    let raw = "";
    try { raw = localStorage.getItem("kq_generator_draft") || ""; } catch (e) {}
    if (!raw) {
      try { raw = sessionStorage.getItem("kq_generator_draft") || ""; } catch (e) {}
    }
    if (!raw) raw = cookieGet("kq_generator_draft");
    if (!raw || raw.length > 20000) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.items) || parsed.items.length > 30) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function writeDraft(draft) {
    const raw = JSON.stringify(draft);
    let localOk = false;
    let sessionOk = false;
    try { localStorage.setItem("kq_generator_draft", raw); localOk = true; } catch (e) {}
    try { sessionStorage.setItem("kq_generator_draft", raw); sessionOk = true; } catch (e) {}
    if (!localOk && !sessionOk && !storageWorks("localStorage") && !storageWorks("sessionStorage")) cookieSet("kq_generator_draft", raw);
  }

  function sameDraft(a, b) {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
  }

  function hideConfirm() {
    if (!confirmBox) return;
    confirmBox.hidden = true;
    if (handoff) handoff.hidden = false;
  }

  function showConfirm() {
    if (handoff) handoff.hidden = true;
    confirmBox.hidden = false;
    confirmBox.focus();
  }

  quote.addEventListener("click", (event) => {
    if (quote.getAttribute("aria-disabled") === "true" || !lastResult) {
      event.preventDefault();
      return;
    }
    const existing = readDraft();
    const next = buildGeneratorDraft(lastResult, existing);
    if (isOwnerDraft(existing) && !sameDraft(existing, next)) {
      event.preventDefault();
      showConfirm();
      return;
    }
    try { writeDraft(next); } catch (e) {}
  });

  const replace = document.getElementById("calc-replace");
  const keep = document.getElementById("calc-keep");
  if (replace) {
    replace.addEventListener("click", () => {
      if (!lastResult) return;
      try { writeDraft(buildGeneratorDraft(lastResult, readDraft())); } catch (e) {}
    });
  }
  if (keep) {
    keep.addEventListener("click", () => {});
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && confirmBox && !confirmBox.hidden) {
      hideConfirm();
      quote.focus();
    }
  });

  restoreInputs();
  syncMode();
  recalc();
}
