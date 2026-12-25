(function () {
  function readSource() {
    const params = new URLSearchParams(window.location.search);
    const stored = {};
    try {
      Object.assign(stored, JSON.parse(sessionStorage.getItem("kq_signup_source") || "{}"));
    } catch {
      // Ignore unreadable session storage.
    }
    const next = {
      utm_source: params.get("utm_source") || stored.utm_source || "",
      utm_medium: params.get("utm_medium") || stored.utm_medium || "",
      utm_campaign: params.get("utm_campaign") || stored.utm_campaign || "",
      referrer_host: stored.referrer_host || "",
    };
    if (!next.referrer_host && document.referrer) {
      try {
        const host = new URL(document.referrer).hostname;
        if (host && host !== window.location.hostname) next.referrer_host = host;
      } catch {
        next.referrer_host = "";
      }
    }
    try {
      sessionStorage.setItem("kq_signup_source", JSON.stringify(next));
    } catch {
      // Signup still works if storage is blocked.
    }
    document.querySelectorAll("[data-source-field]").forEach((input) => {
      const key = input.getAttribute("data-source-field");
      if (key && next[key] && !input.value) input.value = next[key];
    });
    document.querySelectorAll('a[href="/signup"], a[href^="/signup?"]').forEach((link) => {
      const href = new URL(link.getAttribute("href"), window.location.origin);
      ["utm_source", "utm_medium", "utm_campaign"].forEach((key) => {
        if (next[key] && !href.searchParams.get(key)) href.searchParams.set(key, next[key]);
      });
      link.setAttribute("href", href.pathname + href.search);
    });
  }
  readSource();

  function absoluteUrl(value) {
    const text = String(value || "");
    if (text.startsWith("/")) return window.location.origin + text;
    return text;
  }

  function absoluteInText(value) {
    return String(value || "").replace(/(^|[\s:])(\/[ei]\/[A-Za-z0-9_-]{16,64})/g, (_, prefix, path) => prefix + window.location.origin + path);
  }

  document.querySelectorAll(".share-url").forEach((el) => {
    el.textContent = absoluteUrl(el.textContent.trim());
  });

  document.querySelectorAll('a[href^="sms:"]').forEach((link) => {
    const href = link.getAttribute("href") || "";
    const marker = "body=";
    const at = href.indexOf(marker);
    if (at < 0) return;
    const body = decodeURIComponent(href.slice(at + marker.length));
    link.setAttribute("href", href.slice(0, at + marker.length) + encodeURIComponent(absoluteInText(body)));
  });

  document.querySelectorAll("[data-print]").forEach((btn) => {
    btn.addEventListener("click", () => window.print());
  });

  document.querySelectorAll("[data-copy-link], [data-copy-text]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const path = btn.getAttribute("data-copy-link");
      const raw = btn.getAttribute("data-copy-text") || (path ? window.location.origin + path : "");
      const text = absoluteUrl(raw);
      try {
        await navigator.clipboard.writeText(text);
        const old = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => {
          btn.textContent = old;
        }, 1200);
      } catch {
        window.prompt("Copy this link", text);
      }
    });
  });

  const form = document.querySelector("[data-estimate-form]");
  if (form) {
    const lines = form.querySelector("[data-lines]");
    const status = form.querySelector("[data-autosave-status]");
    const totalEl = document.getElementById("live-total-display");
    let estimateId = form.getAttribute("data-estimate-id") || "";
    let timer = null;
    let saveChain = Promise.resolve();
    let submitting = false;

    function collect() {
      const items = [...form.querySelectorAll("[data-line]")].map((row) => ({
        description: row.querySelector("[data-field='description']").value,
        qty: row.querySelector("[data-field='qty']").value,
        unit: row.querySelector("[data-field='unit']").value,
        price: row.querySelector("[data-field='price']").value,
      }));
      return {
        customer_name: form.customer_name.value,
        customer_contact: form.customer_contact.value,
        job_title: form.job_title.value,
        not_included: form.not_included.value,
        valid_until: form.valid_until.value || form.valid_until.getAttribute("data-legacy-valid-until") || "",
        tax_percent: form.tax_percent.value,
        deposit: form.deposit ? form.deposit.value : "",
        items,
      };
    }

    function addLine(data = {}) {
      const row = document.createElement("div");
      row.className = "line-row";
      row.setAttribute("data-line", "");
      row.innerHTML =
        '<input type="text" name="item_description" data-field="description" maxlength="200" placeholder="Work or material">' +
        '<div class="qty-unit-price">' +
        '<input type="text" name="item_qty" data-field="qty" inputmode="decimal" value="1">' +
        '<input type="text" name="item_unit" data-field="unit" maxlength="24" placeholder="hr, sq ft, each">' +
        '<input type="text" name="item_price" data-field="price" inputmode="decimal" placeholder="0.00">' +
        "</div>";
      if (data.description) row.querySelector("[data-field='description']").value = data.description;
      if (data.unit) row.querySelector("[data-field='unit']").value = data.unit;
      if (data.price) row.querySelector("[data-field='price']").value = data.price;
      lines.appendChild(row);
    }

    form.querySelector("[data-add-line]")?.addEventListener("click", () => addLine());
    document.querySelectorAll(".saved-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const empty = [...form.querySelectorAll("[data-line]")].find((row) => {
          return !row.querySelector("[data-field='description']").value && !row.querySelector("[data-field='price']").value;
        });
        const data = {
          description: chip.getAttribute("data-desc") || "",
          unit: chip.getAttribute("data-unit") || "",
          price: chip.getAttribute("data-price") || "",
        };
        if (empty) {
          empty.querySelector("[data-field='description']").value = data.description;
          empty.querySelector("[data-field='unit']").value = data.unit;
          empty.querySelector("[data-field='price']").value = data.price;
        } else {
          addLine(data);
        }
        scheduleSave();
      });
    });

    async function autosave() {
      const payload = collect();
      const hasLine = payload.items.some((it) => it.description || it.price);
      if (!hasLine) return false;
      try {
        if (!estimateId) {
          const res = await fetch("/api/estimates", {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok) {
            if (status) status.textContent = data.error || "Could not autosave.";
            return false;
          }
          estimateId = String(data.estimate.id);
          form.setAttribute("data-estimate-id", estimateId);
          form.action = "/estimates/" + estimateId + "/save";
          history.replaceState({}, "", "/estimates/" + estimateId + "/edit");
          if (totalEl) totalEl.textContent = formatMoney(data.estimate.total_cents);
        } else {
          const res = await fetch("/api/estimates/" + estimateId, {
            method: "PATCH",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok) {
            if (status) status.textContent = data.error || "Could not autosave.";
            return false;
          }
          if (totalEl) totalEl.textContent = formatMoney(data.estimate.total_cents);
        }
        if (status) status.textContent = "Saved";
        return true;
      } catch {
        if (status) status.textContent = "Autosave paused";
        return false;
      }
    }

    function queueSave() {
      saveChain = saveChain.then(autosave, autosave);
      return saveChain;
    }

    function scheduleSave() {
      if (status) status.textContent = "Saving…";
      clearTimeout(timer);
      timer = setTimeout(queueSave, 500);
    }

    form.addEventListener("input", scheduleSave);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitting) return;
      submitting = true;
      clearTimeout(timer);
      try {
        const saved = await queueSave();
        if (saved && estimateId) {
          window.location.href = "/estimates/" + estimateId;
          return;
        }
      } catch {
        if (status) status.textContent = "Could not save before preview.";
      }
      submitting = false;
      form.submit();
    });
  }

  function formatMoney(cents) {
    const n = Number(cents) || 0;
    return "$" + (n / 100).toFixed(2);
  }

  const demo = document.querySelector("[data-demo-root]");
  if (demo) {
    const STATES = {
      write: { badge: "ESTIMATE #1042 · DRAFT", status: "Draft", pill: "status-draft", total: "Total", btn: "Send the link", next: "sent", note: "Add the work and prices on your phone." },
      sent: { badge: "ESTIMATE #1042 · SENT", status: "Sent", pill: "status-sent", total: "Total", btn: "Customer approves", next: "approved", note: "Copy the link, or open it in your own phone’s text messages." },
      approved: { badge: "ESTIMATE #1042 · APPROVED", status: "Accepted", pill: "status-accepted", total: "Approved total", btn: "Turn into invoice", next: "invoice", note: "Approved with no account needed. One tap turns it into an invoice." },
      invoice: { badge: "INVOICE #1042 · UNPAID", status: "Unpaid", pill: "status-unpaid", total: "Amount due", btn: "Mark paid", next: "paid", note: "Your customer pays you directly. You mark the invoice paid." },
      paid: { badge: "INVOICE #1042 · PAID", status: "Paid", pill: "status-paid", total: "Total paid", btn: "Replay flow", next: "write", note: "Paid. The list shows accepted, unpaid, and paid." },
    };
    const badge = demo.querySelector("[data-demo-badge]");
    const pill = demo.querySelector("[data-demo-pill]");
    const statusText = demo.querySelector("[data-demo-status]");
    const totalLabel = demo.querySelector("[data-demo-total-label]");
    const actionBtn = demo.querySelector("[data-demo-action]");
    const note = demo.querySelector("[data-demo-note]");
    const tabs = document.querySelectorAll("[data-demo-step]");
    let current = "write";

    function applyStep(step) {
      const cfg = STATES[step] || STATES.write;
      current = STATES[step] ? step : "write";
      badge.textContent = cfg.badge;
      pill.className = "status-pill " + cfg.pill;
      statusText.textContent = cfg.status;
      totalLabel.textContent = cfg.total;
      actionBtn.textContent = cfg.btn;
      note.textContent = cfg.note;
      tabs.forEach((t) => t.classList.toggle("active", t.getAttribute("data-demo-step") === current));
    }

    tabs.forEach((t) => t.addEventListener("click", () => applyStep(t.getAttribute("data-demo-step"))));
    actionBtn.addEventListener("click", () => applyStep(STATES[current].next));
  }
})();
