(function () {
  var root = document.getElementById("quote-generator");
  if (!root) return;
  var KEY = "kq_generator_draft";
  var MAX_LINES = 30;

  function money(n) {
    var v = Math.round((Number(n) || 0) * 100) / 100;
    return "$" + v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function num(value) {
    var n = Number(String(value || "").replace(/,/g, "").replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(n) ? n : 0;
  }
  function clip(value, max) {
    return String(value == null ? "" : value).slice(0, max);
  }
  function preset(slug) {
    return document.querySelector('[data-preset="' + slug + '"]');
  }
  function sampleLines(slug) {
    var box = preset(slug);
    if (!box) return [];
    return Array.prototype.map.call(box.querySelectorAll("[data-sample-line]"), function (el) {
      return {
        description: clip(el.getAttribute("data-desc"), 200),
        qty: clip(el.getAttribute("data-qty") || "1", 16),
        unit: clip(el.getAttribute("data-unit"), 24),
        price: clip(el.getAttribute("data-price") || "0.00", 16),
      };
    });
  }
  function sampleExclusion(slug) {
    var box = preset(slug);
    var el = box && box.querySelector("[data-exclusion]");
    return el ? clip(el.textContent, 500) : "";
  }
  function tradeName(slug) {
    var box = preset(slug);
    return box ? clip(box.getAttribute("data-trade-name"), 80) : "Quote";
  }

  function validDraft(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.v !== 1) return null;
    var trade = String(raw.trade || "");
    if (!preset(trade)) return null;
    if (!Array.isArray(raw.items) || raw.items.length > MAX_LINES) return null;
    var items = [];
    for (var i = 0; i < raw.items.length; i++) {
      var it = raw.items[i];
      if (!it || typeof it !== "object") return null;
      items.push({
        description: clip(it.description, 200),
        qty: clip(it.qty, 16),
        unit: clip(it.unit, 24),
        price: clip(it.price, 16),
      });
    }
    var deposit = clip(raw.depositPercent, 6);
    if (deposit && !/^\d{0,3}(\.\d{0,2})?$/.test(deposit)) deposit = "";
    if (deposit && num(deposit) > 100) deposit = "100";
    return {
      v: 1,
      trade: trade,
      businessName: clip(raw.businessName, 120),
      items: items,
      notIncluded: clip(raw.notIncluded, 500),
      depositPercent: deposit,
      sample: Boolean(raw.sample),
    };
  }


  var memoryDraft = "";

  function cookieGet(name) {
    try {
      var parts = String(document.cookie || "").split(";");
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i].trim();
        if (part.indexOf(name + "=") === 0) return decodeURIComponent(part.slice(name.length + 1));
      }
    } catch (e) {}
    return "";
  }

  function cookieSet(name, value) {
    try {
      var encoded = encodeURIComponent(value);
      if (encoded.length > 3500) return false;
      document.cookie = name + "=" + encoded + "; Path=/; Max-Age=86400; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
      return cookieGet(name) === value;
    } catch (e) {
      return false;
    }
  }

  function readStoredDraftRaw() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return raw;
    } catch (e) {}
    try {
      var sess = sessionStorage.getItem(KEY);
      if (sess) return sess;
    } catch (e) {}
    var cookie = cookieGet(KEY);
    if (cookie) return cookie;
    return memoryDraft || "";
  }

  function storageWorks(kind) {
    try {
      var store = window[kind];
      var probe = "__kq_probe__";
      store.setItem(probe, "1");
      store.removeItem(probe);
      return true;
    } catch (e) {
      return false;
    }
  }

  function writeStoredDraftRaw(raw) {
    memoryDraft = raw;
    var localOk = false;
    var sessionOk = false;
    try { localStorage.setItem(KEY, raw); localOk = true; } catch (e) {}
    try { sessionStorage.setItem(KEY, raw); sessionOk = true; } catch (e) {}
    if (!localOk && !sessionOk && !storageWorks("localStorage") && !storageWorks("sessionStorage")) {
      cookieSet(KEY, raw);
    }
  }

  function readDraft() {
    try {
      var raw = readStoredDraftRaw();
      if (!raw || raw.length > 20000) return null;
      return validDraft(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  var linesEl = document.getElementById("gen-lines");
  var tradeEl = document.getElementById("gen-trade");
  var businessEl = document.getElementById("gen-business");
  var noteEl = document.getElementById("gen-not-included");
  var depositEl = document.getElementById("gen-deposit");
  var sampleNote = document.getElementById("gen-sample-note");
  var usingSample = true;
  var draftStartedTracked = false;
  try {
    draftStartedTracked = sessionStorage.getItem("kq_gen_draft_started") === "1";
  } catch (e) {}

  function trackDraftStarted() {
    if (draftStartedTracked) return;
    draftStartedTracked = true;
    try {
      sessionStorage.setItem("kq_gen_draft_started", "1");
    } catch (e) {}
    if (typeof window.kqTrack === "function") {
      window.kqTrack("generator_draft_started", tradeEl.value || "", { trade: tradeEl.value || "" });
    }
  }

  function addLine(item) {
    if (linesEl.children.length >= MAX_LINES) return;
    item = item || { description: "", qty: "1", unit: "", price: "" };
    var row = document.createElement("div");
    row.className = "gen-line";
    row.setAttribute("data-gen-line", "");

    var desc = document.createElement("input");
    desc.type = "text";
    desc.maxLength = 200;
    desc.placeholder = "Description";
    desc.setAttribute("data-gen-desc", "");
    desc.setAttribute("aria-label", "Line description");
    desc.value = item.description || "";

    var qty = document.createElement("input");
    qty.type = "text";
    qty.inputMode = "decimal";
    qty.maxLength = 16;
    qty.setAttribute("data-gen-qty", "");
    qty.setAttribute("aria-label", "Quantity");
    qty.value = item.qty || "1";

    var unit = document.createElement("input");
    unit.type = "text";
    unit.maxLength = 24;
    unit.placeholder = "unit";
    unit.setAttribute("data-gen-unit", "");
    unit.setAttribute("aria-label", "Unit");
    unit.value = item.unit || "";

    var price = document.createElement("input");
    price.type = "text";
    price.inputMode = "decimal";
    price.maxLength = 16;
    price.placeholder = "0.00";
    price.setAttribute("data-gen-price", "");
    price.setAttribute("aria-label", "Unit price");
    price.value = item.price || "";

    var remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-secondary gen-remove";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", "Remove line");
    remove.addEventListener("click", function () {
      row.remove();
      usingSample = false;
      trackDraftStarted();
      render();
      save();
    });

    function labeled(text, input) {
      var wrap = document.createElement("label");
      wrap.className = "gen-mini";
      var cap = document.createElement("span");
      cap.textContent = text;
      wrap.appendChild(cap);
      wrap.appendChild(input);
      return wrap;
    }
    var grid = document.createElement("div");
    grid.className = "gen-line-nums";
    grid.appendChild(labeled("Qty", qty));
    grid.appendChild(labeled("Unit", unit));
    grid.appendChild(labeled("Price", price));
    grid.appendChild(remove);
    row.appendChild(desc);
    row.appendChild(grid);
    linesEl.appendChild(row);
  }

  function collectItems() {
    return Array.prototype.map.call(linesEl.querySelectorAll("[data-gen-line]"), function (row) {
      return {
        description: clip(row.querySelector("[data-gen-desc]").value, 200),
        qty: clip(row.querySelector("[data-gen-qty]").value, 16),
        unit: clip(row.querySelector("[data-gen-unit]").value, 24),
        price: clip(row.querySelector("[data-gen-price]").value, 16),
      };
    });
  }

  function totals() {
    var items = collectItems();
    var subtotal = 0;
    items.forEach(function (it) {
      subtotal += num(it.qty) * num(it.price);
    });
    var pct = num(depositEl.value);
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    var deposit = subtotal * pct / 100;
    return { items: items, subtotal: subtotal, pct: pct, deposit: deposit };
  }

  function render() {
    var t = totals();
    document.getElementById("gen-live-total").textContent = money(t.subtotal);
    document.getElementById("gen-preview-business").textContent = businessEl.value.trim() || "Your business name";
    document.getElementById("gen-preview-title").textContent = tradeName(tradeEl.value) + " quote";
    var meta = document.querySelector("#gen-preview .doc-meta");
    if (meta) meta.textContent = usingSample ? "Estimate · Sample / example data" : "Estimate";
    if (sampleNote) sampleNote.hidden = !usingSample;

    var previewLines = document.getElementById("gen-preview-lines");
    previewLines.replaceChildren();
    t.items.forEach(function (it) {
      var line = document.createElement("div");
      line.className = "doc-line";
      var left = document.createElement("div");
      var desc = document.createElement("div");
      desc.className = "doc-line-desc";
      desc.textContent = it.description || "Line item";
      var sub = document.createElement("div");
      sub.className = "doc-line-sub num";
      sub.textContent = (it.qty || "0") + (it.unit ? " " + it.unit : "") + " × " + money(num(it.price));
      left.appendChild(desc);
      left.appendChild(sub);
      var amt = document.createElement("div");
      amt.className = "doc-line-amount num";
      amt.textContent = money(num(it.qty) * num(it.price));
      line.appendChild(left);
      line.appendChild(amt);
      previewLines.appendChild(line);
    });

    var totalsEl = document.getElementById("gen-preview-totals");
    totalsEl.replaceChildren();
    function totalRow(label, value, grand) {
      var row = document.createElement("div");
      if (grand) row.className = "doc-grand";
      var a = document.createElement("span");
      a.textContent = label;
      var b = document.createElement(grand ? "strong" : "span");
      b.className = "num";
      b.textContent = value;
      row.appendChild(a);
      row.appendChild(b);
      totalsEl.appendChild(row);
    }
    totalRow("Subtotal", money(t.subtotal), false);
    totalRow("Total", money(t.subtotal), true);
    if (t.pct > 0) {
      totalRow("Deposit (" + t.pct + "%)", money(t.deposit), false);
      totalRow("Balance", money(Math.max(0, t.subtotal - t.deposit)), false);
    }
    var excluded = document.getElementById("gen-preview-excluded");
    var note = noteEl.value.trim();
    if (note) {
      excluded.hidden = false;
      excluded.textContent = "Not included: " + note;
    } else {
      excluded.hidden = true;
      excluded.textContent = "";
    }
  }

  function save() {
    var draft = {
      v: 1,
      trade: tradeEl.value,
      businessName: clip(businessEl.value, 120),
      items: collectItems(),
      notIncluded: clip(noteEl.value, 500),
      depositPercent: clip(depositEl.value, 6),
      sample: usingSample,
    };
    writeStoredDraftRaw(JSON.stringify(draft));
  }

  function loadTrade(slug, keepNote) {
    linesEl.replaceChildren();
    sampleLines(slug).forEach(addLine);
    if (!keepNote) noteEl.value = sampleExclusion(slug);
    usingSample = true;
    render();
    save();
  }

  function applyDraft(draft) {
    tradeEl.value = draft.trade;
    businessEl.value = draft.businessName;
    noteEl.value = draft.notIncluded;
    depositEl.value = draft.depositPercent;
    linesEl.replaceChildren();
    (draft.items.length ? draft.items : [{ description: "", qty: "1", unit: "", price: "" }]).forEach(addLine);
    usingSample = Boolean(draft.sample);
    render();
  }

  var locked = root.getAttribute("data-trade-locked") === "1";
  var pageTrade = root.getAttribute("data-trade") || "plumbing";
  var draft = readDraft();
  if (draft && (!locked || draft.trade === pageTrade)) {
    applyDraft(draft);
  } else {
    tradeEl.value = pageTrade;
    loadTrade(pageTrade, false);
  }

  tradeEl.addEventListener("change", function () {
    loadTrade(tradeEl.value, false);
  });
  document.getElementById("gen-add-line").addEventListener("click", function () {
    addLine();
    usingSample = false;
    trackDraftStarted();
    render();
    save();
  });
  root.addEventListener("input", function (e) {
    if (e.target && e.target.closest && e.target.closest("[data-gen-line]")) usingSample = false;
    trackDraftStarted();
    render();
    save();
  });

  function inAppBrowser() {
    var ua = navigator.userAgent || "";
    return /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger/i.test(ua);
  }

  function quoteText() {
    var preview = document.getElementById("gen-preview");
    var text = preview ? (preview.innerText || preview.textContent || "") : "";
    return text.replace(/\n{3,}/g, "\n\n").trim();
  }

  function fallbackCopy(text) {
    try {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(area);
      if (ok) return true;
    } catch (e) {}
    window.prompt("Copy this quote", text);
    return false;
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
      return;
    }
    done(fallbackCopy(text));
  }

  function showPrintFallback() {
    var box = document.getElementById("gen-print-fallback");
    if (!box) {
      box = document.createElement("div");
      box.id = "gen-print-fallback";
      box.className = "gen-print-fallback";
      box.setAttribute("role", "status");
      var actions = document.querySelector(".gen-actions");
      actions.parentNode.insertBefore(box, actions.nextSibling);
    }
    box.hidden = false;
    box.innerHTML = "";
    var msg = document.createElement("p");
    msg.textContent = "This browser cannot open the print dialog. Copy the quote, or open this page in Safari or Chrome to print or save a PDF.";
    var copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn btn-secondary";
    copyBtn.textContent = "Copy quote text";
    copyBtn.addEventListener("click", function () {
      copyText(quoteText(), function (ok) {
        copyBtn.textContent = ok ? "Copied" : "Copy quote text";
      });
    });
    box.appendChild(msg);
    box.appendChild(copyBtn);
    if (typeof navigator.share === "function") {
      var shareBtn = document.createElement("button");
      shareBtn.type = "button";
      shareBtn.className = "btn btn-secondary";
      shareBtn.textContent = "Share quote text";
      shareBtn.addEventListener("click", function () {
        navigator.share({ title: "Quote", text: quoteText() }).catch(function () {});
      });
      box.appendChild(shareBtn);
    }
  }

  document.getElementById("gen-print").addEventListener("click", function () {
    if (inAppBrowser() || typeof window.print !== "function") {
      showPrintFallback();
      return;
    }
    document.body.classList.add("gen-printing");
    try {
      window.print();
    } catch (e) {
      document.body.classList.remove("gen-printing");
      showPrintFallback();
    }
  });
  window.addEventListener("afterprint", function () {
    document.body.classList.remove("gen-printing");
  });
  document.getElementById("gen-send").addEventListener("click", function () {
    save();
    var send = document.getElementById("gen-send");
    var persisted = false;
    try { persisted = Boolean(localStorage.getItem(KEY) || sessionStorage.getItem(KEY)); } catch (e) {}
    if (!persisted) persisted = Boolean(cookieGet(KEY));
    if (!persisted && memoryDraft) {
      var href = send.getAttribute("href") || "";
      send.setAttribute("href", href.split("#")[0] + "#gd=" + encodeURIComponent(memoryDraft));
    }
    if (typeof window.kqTrack === "function") {
      window.kqTrack("generator_send_clicked", tradeEl.value || "", { trade: tradeEl.value || "" });
    }
  });
})();
