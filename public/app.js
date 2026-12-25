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

  // iPhone, iPad, and Mac Messages expect sms:<number>&body=...; Android expects sms:<number>?body=...
  function appleSmsDevice() {
    const ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true;
    return /Macintosh/i.test(ua) && !/Android/i.test(ua);
  }

  function smsDigits(phone) {
    const digits = String(phone || "").replace(/[^\d+]/g, "");
    return digits.replace(/\+/g, "").length >= 7 ? digits : "";
  }

  function smsHrefFor(phone, body) {
    const digits = smsDigits(phone);
    const encoded = encodeURIComponent(body);
    if (appleSmsDevice()) return digits ? "sms:" + digits + "&body=" + encoded : "sms:&body=" + encoded;
    return digits ? "sms:" + digits + "?body=" + encoded : "sms:?body=" + encoded;
  }

  function mailtoHrefFor(email, subject, body) {
    const to = String(email || "").trim();
    const safeTo = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(to) ? encodeURIComponent(to).replace(/%40/g, "@") : "";
    return "mailto:" + safeTo + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  function smsBodyFromHref(href) {
    const at = href.indexOf("body=");
    if (at < 0) return null;
    try {
      return decodeURIComponent(href.slice(at + 5));
    } catch {
      return null;
    }
  }

  function smsPhoneFromHref(href) {
    const rest = href.slice(4);
    const end = rest.search(/[?&]/);
    const raw = end < 0 ? rest : rest.slice(0, end);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  function refreshSmsLink(link) {
    const href = link.getAttribute("href") || "";
    if (!href.startsWith("sms:")) return;
    const body = smsBodyFromHref(href);
    if (body == null) return;
    link.setAttribute("href", smsHrefFor(smsPhoneFromHref(href), absoluteInText(body)));
  }

  document.querySelectorAll('a[href^="sms:"]').forEach(refreshSmsLink);

  document.querySelectorAll('a[href^="mailto:"]').forEach((link) => {
    const href = link.getAttribute("href") || "";
    const at = href.indexOf("body=");
    if (at < 0) return;
    try {
      const body = decodeURIComponent(href.slice(at + 5));
      link.setAttribute("href", href.slice(0, at + 5) + encodeURIComponent(absoluteInText(body)));
    } catch {
      // Leave the original link if it cannot be decoded.
    }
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
        customer_email: form.customer_email ? form.customer_email.value : "",
        job_site: form.job_site ? form.job_site.value : "",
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
    function chosenChannel() {
      const checked = form.querySelector('input[name="send_via"]:checked');
      const value = checked ? checked.value : "sms";
      return value === "email" || value === "both" ? value : "sms";
    }

    function showSendError(message, fieldId) {
      const box = form.querySelector("[data-send-error]");
      if (box) {
        box.textContent = message;
        box.hidden = false;
      }
      form.querySelectorAll(".field-invalid").forEach((el) => el.classList.remove("field-invalid"));
      const field = fieldId ? document.getElementById(fieldId) : null;
      if (field) {
        field.classList.add("field-invalid");
        field.focus({ preventScroll: false });
        field.scrollIntoView({ block: "center", behavior: "smooth" });
      } else if (box) {
        box.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }

    // Returns true when Save & Send can continue for the chosen channel.
    function sendRecipientReady(channel) {
      const phone = smsDigits(form.customer_contact ? form.customer_contact.value : "");
      const email = String(form.customer_email ? form.customer_email.value : "").trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      const needPhone = (channel === "sms" || channel === "both") && !phone;
      const needEmail = (channel === "email" || channel === "both") && !emailOk;
      if (!needPhone && !needEmail) return true;
      if (needPhone && needEmail) {
        showSendError("Add the customer's phone number and email to send by text and email, or choose Save Draft.", "customer_contact");
      } else if (needPhone) {
        showSendError("Add the customer's phone number to send by text, or choose Save Draft.", "customer_contact");
      } else {
        showSendError(email ? "Enter a valid customer email to send by email, or choose Save Draft." : "Add the customer's email to send by email, or choose Save Draft.", "customer_email");
      }
      return false;
    }

    form.querySelectorAll('input[name="send_via"]').forEach((input) => {
      input.addEventListener("change", () => {
        const box = form.querySelector("[data-send-error]");
        if (box) box.hidden = true;
        form.querySelectorAll(".field-invalid").forEach((el) => el.classList.remove("field-invalid"));
      });
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitting) return;
      const submitter = event.submitter;
      const wantsSend = Boolean(submitter && submitter.getAttribute("name") === "intent" && submitter.value === "send");
      const channel = chosenChannel();
      if (wantsSend && !sendRecipientReady(channel)) return;
      submitting = true;
      clearTimeout(timer);
      const destination = (id) => "/estimates/" + id + (wantsSend ? "?send=" + channel : "");
      try {
        const saved = await queueSave();
        if (saved && estimateId) {
          window.location.href = destination(estimateId);
          return;
        }
      } catch {
        if (status) status.textContent = "Could not save before preview.";
      }
      submitting = false;
      // Fall back to a normal form post, keeping which button was pressed.
      let intentField = form.querySelector('input[type="hidden"][name="intent"]');
      if (!intentField) {
        intentField = document.createElement("input");
        intentField.type = "hidden";
        intentField.name = "intent";
        form.appendChild(intentField);
      }
      intentField.value = wantsSend ? "send" : "draft";
      form.submit();
    });
  }


  const sendCard = document.querySelector("[data-send-card]");
  if (sendCard) {
    const estimateId = sendCard.getAttribute("data-estimate-id") || "";
    const phone = sendCard.getAttribute("data-phone") || "";
    const email = sendCard.getAttribute("data-email") || "";
    const message = absoluteInText(sendCard.getAttribute("data-message") || "");
    const subject = sendCard.getAttribute("data-subject") || "";
    const action = sendCard.querySelector("[data-send-action]");
    const steps = sendCard.querySelector("[data-send-steps]");
    const errorBox = sendCard.querySelector("[data-send-error]");
    const smsHref = smsHrefFor(phone, message);
    const mailHref = mailtoHrefFor(email, subject, message);

    sendCard.querySelectorAll("[data-send-step-sms], [data-banner-sms]").forEach((a) => a.setAttribute("href", smsHref));
    sendCard.querySelectorAll("[data-send-step-mail], [data-banner-mail]").forEach((a) => a.setAttribute("href", mailHref));
    const banner = document.querySelector("[data-send-banner]");
    if (banner) {
      banner.querySelectorAll("[data-banner-sms]").forEach((a) => a.setAttribute("href", smsHref));
      banner.querySelectorAll("[data-banner-mail]").forEach((a) => a.setAttribute("href", mailHref));
    }

    function currentChannel() {
      const checked = sendCard.querySelector('input[data-send-channel]:checked');
      const value = checked ? checked.value : sendCard.getAttribute("data-channel") || "sms";
      return value === "email" || value === "both" ? value : "sms";
    }

    function labelFor(channel) {
      if (channel === "email") return "Send via Email";
      if (channel === "both") return "Send via Email & Text";
      return "Send via Text";
    }

    function applyChannel() {
      const channel = currentChannel();
      sendCard.setAttribute("data-channel", channel);
      if (action) {
        action.textContent = labelFor(channel);
        action.setAttribute("href", channel === "email" ? mailHref : smsHref);
      }
      if (steps && channel !== "both") steps.hidden = true;
      if (errorBox) errorBox.hidden = true;
    }

    // Marks the estimate sent without blocking the tap, so iPhone Safari keeps the
    // user gesture and opens Messages or Mail right away.
    function markSentInBackground(channel) {
      if (!estimateId || sendCard.getAttribute("data-can-send") !== "1") return;
      const url = "/api/estimates/" + estimateId + "/send";
      const payload = JSON.stringify({ channel });
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: "application/json" });
          if (navigator.sendBeacon(url, blob)) return;
        }
      } catch {
        // Fall through to fetch.
      }
      try {
        fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: payload,
          keepalive: true,
          credentials: "same-origin",
        }).catch(() => {});
      } catch {
        // Sending the message still works if the status update fails.
      }
    }

    function missingNote(channel) {
      const noPhone = !smsDigits(phone);
      const noEmail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
      const notes = [];
      if ((channel === "sms" || channel === "both") && noPhone) notes.push("No phone number is saved, so pick the contact in Messages.");
      if ((channel === "email" || channel === "both") && noEmail) notes.push("No email is saved, so add the recipient in Mail.");
      if (errorBox && notes.length) {
        errorBox.textContent = notes.join(" ");
        errorBox.hidden = false;
      }
    }

    sendCard.querySelectorAll('input[data-send-channel]').forEach((input) => {
      input.addEventListener("change", applyChannel);
    });
    applyChannel();

    if (action) {
      action.addEventListener("click", () => {
        const channel = currentChannel();
        markSentInBackground(channel);
        missingNote(channel);
        if (channel === "both" && steps) steps.hidden = false;
      });
    }

    document.querySelectorAll("[data-send-launch], [data-send-step-sms], [data-send-step-mail], [data-send-copy]").forEach((el) => {
      el.addEventListener("click", () => {
        const bannerChannel = banner ? banner.getAttribute("data-channel") : "";
        markSentInBackground(bannerChannel || currentChannel());
      });
    });

    if (banner && steps && banner.getAttribute("data-channel") === "both") {
      steps.hidden = false;
    }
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
