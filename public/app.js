(function () {
  function isInternalUtm(src, med) {
    const s = String(src || "").trim().toLowerCase();
    const m = String(med || "").trim().toLowerCase();
    if (!s || s === "product") return false;
    if (s === "site" || s === "internal") return true;
    if (s === "seo" && (!m || m === "content")) return true;
    return false;
  }

  function readSource() {
    const params = new URLSearchParams(window.location.search);
    const stored = {};
    try {
      Object.assign(stored, JSON.parse(localStorage.getItem("kq_first_touch") || "{}"));
    } catch {
      // Ignore unreadable local storage.
    }
    try {
      const sess = JSON.parse(sessionStorage.getItem("kq_signup_source") || "{}");
      if (!stored.utm_source && sess.utm_source && !isInternalUtm(sess.utm_source, sess.utm_medium)) {
        stored.utm_source = sess.utm_source;
        stored.utm_medium = sess.utm_medium || "";
        stored.utm_campaign = sess.utm_campaign || "";
      }
      if (!stored.referrer_host && sess.referrer_host) stored.referrer_host = sess.referrer_host;
      if (!stored.landing_path && sess.landing_path) stored.landing_path = sess.landing_path;
      if (!stored.internal_source && sess.internal_source) stored.internal_source = sess.internal_source;
      if ((!stored.internal_steps || !stored.internal_steps.length) && Array.isArray(sess.internal_steps)) {
        stored.internal_steps = sess.internal_steps;
      }
    } catch {
      // Ignore unreadable session storage.
    }

    const urlSrc = params.get("utm_source") || "";
    const urlMed = params.get("utm_medium") || "";
    const urlCamp = params.get("utm_campaign") || "";
    const urlInternal = isInternalUtm(urlSrc, urlMed);
    const storedExternal = stored.utm_source && !isInternalUtm(stored.utm_source, stored.utm_medium);

    const steps = Array.isArray(stored.internal_steps) ? stored.internal_steps.slice() : [];
    let internalSource = stored.internal_source || "";
    if (urlInternal) {
      const step =
        urlSrc.toLowerCase() === "site"
          ? (urlMed || params.get("from") || "site").toLowerCase()
          : urlSrc.toLowerCase() === "seo"
            ? urlCamp ? "seo:" + urlCamp.toLowerCase() : "seo"
            : (urlCamp || urlMed || "internal").toLowerCase();
      if (step && steps.indexOf(step) < 0) steps.push(step);
      internalSource = step || internalSource;
    } else if ((params.get("from") || "").toLowerCase() === "generator") {
      if (steps.indexOf("generator") < 0) steps.push("generator");
      internalSource = internalSource || "generator";
    }

    let kqSid = "";
    try {
      const rawSid = sessionStorage.getItem("kq_sid") || "";
      kqSid = rawSid.split(":")[0] || "";
    } catch {
      kqSid = "";
    }

    const next = {
      utm_source: storedExternal ? stored.utm_source : urlInternal ? "" : urlSrc,
      utm_medium: storedExternal ? stored.utm_medium || "" : urlInternal ? "" : urlMed,
      utm_campaign: storedExternal ? stored.utm_campaign || "" : urlInternal ? "" : urlCamp,
      referrer_host: stored.referrer_host || "",
      landing_path: stored.landing_path || window.location.pathname || "/",
      internal_source: internalSource,
      internal_steps: steps.length ? JSON.stringify(steps) : "",
      kq_sid: kqSid,
    };
    if (!next.referrer_host && document.referrer) {
      try {
        const host = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, "");
        const selfHost = window.location.hostname.toLowerCase().replace(/^www\./, "");
        if (host && host !== selfHost && host !== "kovaquote.com" && !host.endsWith(".kovaquote.com")) {
          next.referrer_host = host;
        }
      } catch {
        next.referrer_host = "";
      }
    }
    try {
      sessionStorage.setItem("kq_signup_source", JSON.stringify({
        ...next,
        internal_steps: steps,
      }));
    } catch {
      // Signup still works if storage is blocked.
    }
    document.querySelectorAll("[data-source-field]").forEach((input) => {
      const key = input.getAttribute("data-source-field");
      if (key && next[key] && !input.value) input.value = next[key];
    });
    document.querySelectorAll('a[href="/signup"], a[href^="/signup?"]').forEach((link) => {
      const href = new URL(link.getAttribute("href"), window.location.origin);
      const linkSrc = href.searchParams.get("utm_source") || "";
      const linkMed = href.searchParams.get("utm_medium") || "";
      if (next.utm_source && (!linkSrc || isInternalUtm(linkSrc, linkMed))) {
        href.searchParams.set("utm_source", next.utm_source);
        if (next.utm_medium) href.searchParams.set("utm_medium", next.utm_medium);
        else href.searchParams.delete("utm_medium");
        if (next.utm_campaign) href.searchParams.set("utm_campaign", next.utm_campaign);
        else href.searchParams.delete("utm_campaign");
        link.setAttribute("href", href.pathname + href.search);
      }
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
        btn.textContent = "Copied!";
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
        client_id: form.client_id ? form.client_id.value : "",
        customer_name: form.customer_name.value,
        customer_contact: form.customer_contact.value,
        customer_email: form.customer_email ? form.customer_email.value : "",
        job_site: form.job_site ? form.job_site.value : "",
        job_title: form.job_title.value,
        not_included: form.not_included.value,
        notes: form.notes ? form.notes.value : "",
        payment_instructions: form.payment_instructions ? form.payment_instructions.value : "",
        valid_until: form.valid_until.value || form.valid_until.getAttribute("data-legacy-valid-until") || "",
        tax_percent: form.tax_percent.value,
        discount: form.discount ? form.discount.value : "",
        deposit: form.deposit ? form.deposit.value : "",
        items,
      };
    }

    function addLine(data = {}) {
      const row = document.createElement("div");
      row.className = "line-row";
      row.setAttribute("data-line", "");
      row.innerHTML =
        '<div class="line-desc-row">' +
        '<input type="text" name="item_description" data-field="description" maxlength="200" placeholder="Work or material">' +
        '<button type="button" class="line-remove-btn" data-remove-line aria-label="Remove line">&times;</button>' +
        '</div>' +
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


  function imessageHrefFor(phone, body) {
    const digits = smsDigits(phone);
    return "sms:" + encodeURIComponent(digits) + "&body=" + encodeURIComponent(body);
  }

  function androidSmsHrefFor(phone, body) {
    const digits = smsDigits(phone);
    return "sms:" + encodeURIComponent(digits) + "?body=" + encodeURIComponent(body);
  }

  function whatsappHrefFor(phone, body) {
    const rawDigits = String(phone || "").replace(/\D/g, "");
    const encoded = encodeURIComponent(body);
    if (rawDigits.length === 10) return "https://wa.me/1" + rawDigits + "?text=" + encoded;
    if (rawDigits.length >= 11) return "https://wa.me/" + rawDigits + "?text=" + encoded;
    return "https://api.whatsapp.com/send?text=" + encoded;
  }

  async function copyPlainText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall through to execCommand fallback.
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  const sendCard = document.querySelector("[data-send-card]");
  if (sendCard) {
    const docType = sendCard.getAttribute("data-doc-type") || "estimate";
    const estimateId = sendCard.getAttribute("data-estimate-id") || "";
    const invoiceId = sendCard.getAttribute("data-invoice-id") || "";
    const phone = sendCard.getAttribute("data-phone") || "";
    const email = sendCard.getAttribute("data-email") || "";
    const shareUrl = absoluteUrl(sendCard.getAttribute("data-share-url") || "");
    let smsMessage = absoluteInText(sendCard.getAttribute("data-message") || "");
    let emailBody = absoluteInText(sendCard.getAttribute("data-email-body") || smsMessage);
    let subject = sendCard.getAttribute("data-subject") || "";

    const action = sendCard.querySelector("[data-send-action]");
    const steps = sendCard.querySelector("[data-send-steps]");
    const errorBox = sendCard.querySelector("[data-send-error]");
    const toastBox = sendCard.querySelector("[data-send-toast]");
    const tweakSms = sendCard.querySelector("[data-tweak-sms]");
    const tweakSubject = sendCard.querySelector("[data-tweak-subject]");
    const tweakEmail = sendCard.querySelector("[data-tweak-email]");
    const banner = document.querySelector("[data-send-banner]");

    if (tweakSms) tweakSms.value = smsMessage;
    if (tweakSubject) tweakSubject.value = subject;
    if (tweakEmail) tweakEmail.value = emailBody;

    let toastTimer = 0;
    function showToast(msg) {
      if (!toastBox) return;
      toastBox.textContent = msg;
      toastBox.hidden = false;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toastBox.hidden = true;
      }, 4000);
    }

    function currentChannel() {
      const checked = sendCard.querySelector('input[data-send-channel]:checked');
      const value = checked ? checked.value : sendCard.getAttribute("data-channel") || "sms";
      return value === "email" || value === "both" ? value : "sms";
    }

    function labelFor(channel) {
      if (docType === "invoice") return "Send by text";
      if (channel === "email") return "Send via Email";
      if (channel === "both") return "Send via Email & Text";
      return "Send via Text";
    }

    function syncChannelLinks() {
      const smsHref = smsHrefFor(phone, smsMessage);
      const imessageHref = imessageHrefFor(phone, smsMessage);
      const androidHref = androidSmsHrefFor(phone, smsMessage);
      const whatsappHref = whatsappHrefFor(phone, smsMessage);
      const mailHref = mailtoHrefFor(email, subject, emailBody);

      sendCard.querySelectorAll("[data-send-step-sms], [data-banner-sms]").forEach((a) => a.setAttribute("href", smsHref));
      sendCard.querySelectorAll("[data-send-step-mail], [data-banner-mail]").forEach((a) => a.setAttribute("href", mailHref));
      sendCard.querySelectorAll("[data-channel-imessage]").forEach((a) => a.setAttribute("href", imessageHref));
      sendCard.querySelectorAll("[data-channel-android]").forEach((a) => a.setAttribute("href", androidHref));
      sendCard.querySelectorAll("[data-channel-whatsapp]").forEach((a) => a.setAttribute("href", whatsappHref));
      sendCard.querySelectorAll("[data-channel-email]").forEach((a) => a.setAttribute("href", mailHref));
      sendCard.querySelectorAll("[data-copy-message]").forEach((btn) => btn.setAttribute("data-copy-message", smsMessage));

      if (banner) {
        banner.querySelectorAll("[data-banner-sms]").forEach((a) => a.setAttribute("href", smsHref));
        banner.querySelectorAll("[data-banner-mail]").forEach((a) => a.setAttribute("href", mailHref));
      }

      const channel = currentChannel();
      sendCard.setAttribute("data-channel", channel);
      if (action) {
        action.textContent = labelFor(channel);
        action.setAttribute("href", channel === "email" ? mailHref : smsHref);
      }
      if (steps && channel !== "both") steps.hidden = true;
      if (errorBox) errorBox.hidden = true;
    }

    // Marks the estimate or invoice sent without blocking the tap, so iPhone Safari
    // keeps the user gesture and opens Messages or Mail right away.
    function markSentInBackground(channel) {
      if (sendCard.getAttribute("data-can-send") !== "1") return;
      const url =
        docType === "invoice"
          ? invoiceId
            ? "/api/invoices/" + invoiceId + "/send"
            : ""
          : estimateId
            ? "/api/estimates/" + estimateId + "/send"
            : "";
      if (!url) return;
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
      input.addEventListener("change", syncChannelLinks);
    });

    if (tweakSms) {
      tweakSms.addEventListener("input", () => {
        smsMessage = tweakSms.value;
        syncChannelLinks();
      });
    }
    if (tweakSubject) {
      tweakSubject.addEventListener("input", () => {
        subject = tweakSubject.value;
        syncChannelLinks();
      });
    }
    if (tweakEmail) {
      tweakEmail.addEventListener("input", () => {
        emailBody = tweakEmail.value;
        syncChannelLinks();
      });
    }

    syncChannelLinks();

    if (action) {
      action.addEventListener("click", () => {
        const channel = currentChannel();
        markSentInBackground(channel);
        missingNote(channel);
        if (channel === "both" && steps) steps.hidden = false;
      });
    }

    sendCard.querySelectorAll("[data-channel-launch]").forEach((el) => {
      const via = el.getAttribute("data-channel-launch") || "";
      if (el.hasAttribute("data-channel-messenger")) {
        el.addEventListener("click", () => {
          copyPlainText(smsMessage).then((ok) => {
            showToast(ok ? "Message copied — paste in Messenger to send." : "Opened Messenger. Copy the message above to paste.");
          });
          markSentInBackground("messenger");
        });
      } else if (el.hasAttribute("data-copy-message")) {
        el.addEventListener("click", async () => {
          const ok = await copyPlainText(smsMessage);
          const original = el.textContent;
          el.textContent = ok ? "Copied" : "Copy failed";
          if (ok) showToast("Message copied to clipboard.");
          markSentInBackground("copy");
          window.setTimeout(() => {
            el.textContent = original;
          }, 1800);
        });
      } else if (el.hasAttribute("data-native-share")) {
        if (typeof navigator.share === "function") {
          el.hidden = false;
          el.addEventListener("click", async () => {
            try {
              await navigator.share({
                title: subject || "KovaQuote",
                text: smsMessage,
                url: shareUrl || undefined,
              });
              markSentInBackground("native_share");
            } catch {
              // User cancelled native share sheet.
            }
          });
        }
      } else {
        el.addEventListener("click", () => {
          if (via) markSentInBackground(via);
        });
      }
    });

    document.querySelectorAll("[data-send-launch], [data-send-step-sms], [data-send-step-mail], [data-send-copy]").forEach((el) => {
      el.addEventListener("click", () => {
        const explicit = el.getAttribute("data-send-launch") || "";
        const bannerChannel = banner ? banner.getAttribute("data-channel") : "";
        markSentInBackground(explicit || bannerChannel || currentChannel());
      });
    });

    if (banner && steps && banner.getAttribute("data-channel") === "both") {
      steps.hidden = false;
    }
  }

  // Live preview + placeholder insertion for Customer Message Settings
  const msgSettingsRoot = document.querySelector("[data-message-settings]");
  if (msgSettingsRoot) {
    const bizNameInput = document.getElementById("business_name");
    const bizPhoneInput = document.getElementById("business_phone");
    const smsPreviewEl = msgSettingsRoot.querySelector("[data-preview-sms]");
    const emailSubjectPreviewEl = msgSettingsRoot.querySelector("[data-preview-email-subject]");
    const emailBodyPreviewEl = msgSettingsRoot.querySelector("[data-preview-email-body]");
    const smsTemplateEl = msgSettingsRoot.querySelector('[data-msg-template="sms"]');
    const emailSubjectTemplateEl = msgSettingsRoot.querySelector('[data-msg-template="email_subject"]');
    const emailTemplateEl = msgSettingsRoot.querySelector('[data-msg-template="email"]');

    function readToggle(prefix, key) {
      const box = msgSettingsRoot.querySelector(`input[data-msg-toggle="${prefix}:${key}"]`);
      return box ? box.checked : false;
    }

    function sampleContext() {
      const businessName =
        (bizNameInput && bizNameInput.value.trim()) ||
        msgSettingsRoot.getAttribute("data-business-name") ||
        "Your Shop";
      const businessPhone =
        (bizPhoneInput && bizPhoneInput.value.trim()) ||
        msgSettingsRoot.getAttribute("data-business-phone") ||
        "(555) 234-5678";
      return {
        customer_name: "Alex Rivera",
        business_name: businessName,
        business_phone: businessPhone,
        number: "#1042",
        job_title: "Kitchen sink & shutoff valve",
        job_site: "77 Elm St",
        total: "$450.00",
        valid_until: "Jan 15, 2027",
        due_date: "Due upon completion",
        notes: "Permit fees not included",
        quote_link: "https://kovaquote.com/e/sample-link",
        doc_type: "estimate",
      };
    }

    function applyPreviewTemplate(template, ctx, cfg) {
      const map = {
        customer_name: ctx.customer_name,
        business_name: ctx.business_name,
        job_title: ctx.job_title,
        quote_link: cfg.include_link ? ctx.quote_link : "",
        invoice_link: cfg.include_link ? ctx.quote_link : "",
        link: cfg.include_link ? ctx.quote_link : "",
        total: cfg.include_price ? ctx.total : "",
        price: cfg.include_price ? ctx.total : "",
        job_site: cfg.include_job_site ? ctx.job_site : "",
        address: cfg.include_job_site ? ctx.job_site : "",
        number: cfg.include_number ? ctx.number : "",
        valid_until: cfg.include_date ? ctx.valid_until : "",
        due_date: cfg.include_date ? ctx.valid_until : "",
        business_phone: cfg.include_business_phone ? ctx.business_phone : "",
        notes: cfg.include_notes ? ctx.notes : "",
        doc_type: ctx.doc_type,
      };
      return String(template)
        .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
          const k = String(key).toLowerCase();
          return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : "";
        })
        .split("\n")
        .map((line) => line.replace(/[ \t]{2,}/g, " ").trimEnd())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }

    function defaultPreviewBody(ctx, cfg) {
      const intro = cfg.include_number
        ? `Hi ${ctx.customer_name}, here is estimate ${ctx.number} from ${ctx.business_name}.`
        : `Hi ${ctx.customer_name}, here is your estimate from ${ctx.business_name}.`;
      const lines = [intro];
      if (cfg.include_notes) {
        lines.push(`Job: ${ctx.job_title}`);
        lines.push(`Notes: ${ctx.notes}`);
      }
      if (cfg.include_job_site) lines.push(`Job site: ${ctx.job_site}`);
      if (cfg.include_price) lines.push(`Total: ${ctx.total}`);
      if (cfg.include_date) lines.push(`Valid until: ${ctx.valid_until}`);
      if (cfg.include_business_phone && ctx.business_phone) lines.push(`Questions? Call or text ${ctx.business_phone}`);
      if (cfg.include_link) lines.push(`Review and approve it here: ${ctx.quote_link}`);
      return lines.join("\n");
    }

    function updateMessagePreviews() {
      const ctx = sampleContext();
      const smsCfg = {
        include_price: readToggle("sms", "include_price"),
        include_job_site: readToggle("sms", "include_job_site"),
        include_number: readToggle("sms", "include_number"),
        include_date: readToggle("sms", "include_date"),
        include_business_phone: readToggle("sms", "include_business_phone"),
        include_notes: readToggle("sms", "include_notes"),
        include_link: readToggle("sms", "include_link"),
      };
      const emailCfg = {
        include_price: readToggle("email", "include_price"),
        include_job_site: readToggle("email", "include_job_site"),
        include_number: readToggle("email", "include_number"),
        include_date: readToggle("email", "include_date"),
        include_business_phone: readToggle("email", "include_business_phone"),
        include_notes: readToggle("email", "include_notes"),
        include_link: readToggle("email", "include_link"),
      };

      const smsTpl = smsTemplateEl ? smsTemplateEl.value.trim() : "";
      const emailSubjTpl = emailSubjectTemplateEl ? emailSubjectTemplateEl.value.trim() : "";
      const emailBodyTpl = emailTemplateEl ? emailTemplateEl.value.trim() : "";

      if (smsPreviewEl) {
        smsPreviewEl.textContent = smsTpl ? applyPreviewTemplate(smsTpl, ctx, smsCfg) : defaultPreviewBody(ctx, smsCfg);
      }
      if (emailSubjectPreviewEl) {
        emailSubjectPreviewEl.textContent = emailSubjTpl
          ? applyPreviewTemplate(emailSubjTpl, ctx, emailCfg)
          : emailCfg.include_number
            ? `Estimate ${ctx.number} from ${ctx.business_name}`
            : `Estimate from ${ctx.business_name}`;
      }
      if (emailBodyPreviewEl) {
        emailBodyPreviewEl.textContent = emailBodyTpl
          ? applyPreviewTemplate(emailBodyTpl, ctx, emailCfg)
          : defaultPreviewBody(ctx, emailCfg);
      }
    }

    msgSettingsRoot.querySelectorAll("input[data-msg-toggle], [data-msg-template]").forEach((el) => {
      el.addEventListener("input", updateMessagePreviews);
      el.addEventListener("change", updateMessagePreviews);
    });
    if (bizNameInput) bizNameInput.addEventListener("input", updateMessagePreviews);
    if (bizPhoneInput) bizPhoneInput.addEventListener("input", updateMessagePreviews);

    msgSettingsRoot.querySelectorAll("[data-insert-token]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const token = btn.getAttribute("data-insert-token") || "";
        const targetId = btn.getAttribute("data-insert-target") || "";
        const target = document.getElementById(targetId);
        if (!target || !token) return;
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        target.value = target.value.slice(0, start) + token + target.value.slice(end);
        target.focus();
        if (typeof target.setSelectionRange === "function") {
          target.setSelectionRange(start + token.length, start + token.length);
        }
        updateMessagePreviews();
      });
    });

    updateMessagePreviews();
  }

  const paySettingsRoot = document.querySelector("[data-payment-settings]");
  if (paySettingsRoot) {
    const payForm = paySettingsRoot.querySelector("[data-payment-form]");
    const payList = paySettingsRoot.querySelector("[data-payment-list]");
    const payJsonInput = paySettingsRoot.querySelector("[data-payment-json]");
    const payEmptyNote = paySettingsRoot.querySelector("[data-payment-empty]");
    const payInstructionsEl = paySettingsRoot.querySelector("[data-payment-instructions]");
    const payPreviewBody = paySettingsRoot.querySelector("[data-payment-preview-body]");

    let presets = [];
    try {
      presets = JSON.parse(paySettingsRoot.getAttribute("data-payment-presets") || "[]");
    } catch {
      presets = [];
    }

    function presetFor(type) {
      return presets.find((p) => p.type === type) || presets[presets.length - 1] || {
        type: "custom",
        label: "Custom method",
        urlPlaceholder: "https://... (optional)",
        qrPlaceholder: "Optional separate QR link",
        instructionsPlaceholder: "Handle, email, phone, or instructions",
        qrDefault: false,
      };
    }

    function safePreviewUrl(raw) {
      const val = String(raw || "").trim();
      if (!val || /javascript:|data:|vbscript:/i.test(val)) return "";
      let candidate = val;
      if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
        if (candidate.includes(":") || !/^[^\s/]+\.[^\s]+$/.test(candidate)) return "";
        candidate = "https://" + candidate;
      }
      try {
        const parsed = new URL(candidate);
        if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || !parsed.hostname.includes(".")) return "";
        return parsed.toString();
      } catch {
        return "";
      }
    }

    function readItemsFromDom() {
      const rows = Array.from(payList.querySelectorAll("[data-pay-item]"));
      return rows.map((row, idx) => {
        const get = (field) => row.querySelector(`[data-pay-field="${field}"]`);
        const label = (get("label")?.value || "").trim();
        const url = (get("url")?.value || "").trim();
        const qrUrl = (get("qr_url")?.value || "").trim();
        const instructions = (get("instructions")?.value || "").trim();
        const qrEnabled = Boolean(get("qr_enabled")?.checked);
        return {
          id: row.getAttribute("data-pay-id") || `pm_${idx + 1}`,
          type: row.getAttribute("data-pay-type") || "custom",
          label,
          url,
          qr_enabled: qrEnabled,
          qr_url: qrUrl,
          instructions,
          enabled: true,
          order: idx,
        };
      });
    }

    function refreshControlsAndPreview() {
      const rows = Array.from(payList.querySelectorAll("[data-pay-item]"));
      if (payEmptyNote) payEmptyNote.hidden = rows.length > 0;
      rows.forEach((row, idx) => {
        const upBtn = row.querySelector('[data-pay-move="up"]');
        const downBtn = row.querySelector('[data-pay-move="down"]');
        if (upBtn) upBtn.disabled = idx === 0;
        if (downBtn) downBtn.disabled = idx === rows.length - 1;
        const titleEl = row.querySelector("[data-pay-title]");
        const labelInput = row.querySelector('[data-pay-field="label"]');
        if (titleEl && labelInput) {
          titleEl.textContent = labelInput.value.trim() || presetFor(row.getAttribute("data-pay-type")).label;
        }
        const qrCheck = row.querySelector('[data-pay-field="qr_enabled"]');
        const qrWrap = row.querySelector("[data-pay-qr-wrap]");
        const qrUrlInput = row.querySelector('[data-pay-field="qr_url"]');
        if (qrWrap && qrCheck) {
          qrWrap.hidden = !qrCheck.checked && !(qrUrlInput && qrUrlInput.value.trim());
        }
      });

      const items = readItemsFromDom();
      if (payJsonInput) payJsonInput.value = JSON.stringify(items);

      if (payPreviewBody) {
        payPreviewBody.textContent = "";
        const generalText = (payInstructionsEl?.value || "").trim();
        if (generalText) {
          const p = document.createElement("p");
          p.className = "pay-instructions-line";
          const strong = document.createElement("strong");
          strong.textContent = "How to pay: ";
          p.appendChild(strong);
          p.appendChild(document.createTextNode(generalText));
          payPreviewBody.appendChild(p);
        }

        const visibleItems = items.filter((item) => item.label || item.url || item.instructions);
        if (visibleItems.length) {
          const wrap = document.createElement("div");
          wrap.className = "pay-methods";
          const heading = document.createElement("p");
          heading.className = "pay-methods-heading";
          const hs = document.createElement("strong");
          hs.textContent = "Ways to pay";
          heading.appendChild(hs);
          wrap.appendChild(heading);

          visibleItems.forEach((item) => {
            const card = document.createElement("div");
            card.className = "pay-method pay-method-card";
            const main = document.createElement("div");
            main.className = "pay-method-main";

            const head = document.createElement("div");
            head.className = "pay-method-head";
            const lbl = document.createElement("span");
            lbl.className = "pay-method-label";
            lbl.textContent = item.label || "Payment method";
            head.appendChild(lbl);

            const href = safePreviewUrl(item.url);
            if (href) {
              const btn = document.createElement("span");
              btn.className = "btn btn-primary btn-sm pay-method-btn";
              const text = /^pay\b/i.test(item.label)
                ? item.label
                : (item.type === "venmo" || item.type === "cashapp" || item.type === "paypal")
                  ? "Pay with " + item.label
                  : "Open " + (item.label || "Link");
              btn.textContent = text + " \u2192";
              head.appendChild(btn);
            }
            main.appendChild(head);

            if (item.instructions) {
              const noteRow = document.createElement("div");
              noteRow.className = "pay-method-note-row";
              const noteSpan = document.createElement("span");
              noteSpan.className = "pay-method-note";
              noteSpan.textContent = item.instructions;
              noteRow.appendChild(noteSpan);
              main.appendChild(noteRow);
            } else if (href) {
              const urlRow = document.createElement("div");
              urlRow.className = "pay-method-url-row";
              const urlSpan = document.createElement("span");
              urlSpan.className = "pay-method-url";
              urlSpan.textContent = href;
              urlRow.appendChild(urlSpan);
              main.appendChild(urlRow);
            }

            card.appendChild(main);
            const qrTarget = item.qr_enabled ? (safePreviewUrl(item.qr_url) || href) : "";
            if (qrTarget) {
              const qrBadge = document.createElement("div");
              qrBadge.className = "pay-qr-preview-badge";
              qrBadge.textContent = "QR code on invoice";
              card.appendChild(qrBadge);
            }
            wrap.appendChild(card);
          });
          payPreviewBody.appendChild(wrap);
        }

        if (!generalText && !visibleItems.length) {
          const emptyP = document.createElement("p");
          emptyP.className = "muted";
          emptyP.textContent = "Add payment methods or plain-text instructions above to preview.";
          payPreviewBody.appendChild(emptyP);
        }
      }
    }

    function createMethodRow(type) {
      const preset = presetFor(type);
      const id = "pm_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
      const item = document.createElement("div");
      item.className = "pay-editor-item";
      item.setAttribute("data-pay-item", "");
      item.setAttribute("data-pay-id", id);
      item.setAttribute("data-pay-type", preset.type);

      const makeHidden = (name, value) => {
        const inp = document.createElement("input");
        inp.type = "hidden";
        inp.name = name;
        inp.value = value;
        return inp;
      };
      item.appendChild(makeHidden("pm_id", id));
      item.appendChild(makeHidden("pm_type", preset.type));

      const head = document.createElement("div");
      head.className = "pay-editor-item-head";
      const title = document.createElement("strong");
      title.className = "pay-editor-item-title";
      title.setAttribute("data-pay-title", "");
      title.textContent = preset.label;
      const actions = document.createElement("div");
      actions.className = "pay-editor-item-actions";

      const mkBtn = (text, attr, val) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn-secondary btn-sm";
        b.setAttribute(attr, val);
        b.textContent = text;
        return b;
      };
      actions.appendChild(mkBtn("Up", "data-pay-move", "up"));
      actions.appendChild(mkBtn("Down", "data-pay-move", "down"));
      actions.appendChild(mkBtn("Remove", "data-pay-remove", ""));
      head.appendChild(title);
      head.appendChild(actions);
      item.appendChild(head);

      const grid = document.createElement("div");
      grid.className = "pay-editor-grid";

      const mkField = (labelText, inputType, name, field, value, placeholder, maxLen, required) => {
        const wrap = document.createElement("div");
        wrap.className = "field";
        const lbl = document.createElement("label");
        lbl.textContent = labelText;
        const inp = document.createElement("input");
        inp.type = inputType;
        inp.name = name;
        inp.maxLength = maxLen;
        inp.value = value;
        inp.placeholder = placeholder;
        inp.setAttribute("data-pay-field", field);
        if (required) inp.required = true;
        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        return { wrap, inp };
      };

      const labelF = mkField("Label", "text", "pm_label", "label", preset.type === "custom" ? "" : preset.label, preset.label, 80, true);
      const urlF = mkField("Payment link (optional)", "url", "pm_url", "url", "", preset.urlPlaceholder, 500, false);
      grid.appendChild(labelF.wrap);
      grid.appendChild(urlF.wrap);
      item.appendChild(grid);

      const noteF = mkField("Text instructions or handle (optional)", "text", "pm_instructions", "instructions", "", preset.instructionsPlaceholder, 400, false);
      item.appendChild(noteF.wrap);

      const qrControls = document.createElement("div");
      qrControls.className = "pay-qr-controls";
      const qrLabel = document.createElement("label");
      qrLabel.className = "toggle-item";
      const qrCheck = document.createElement("input");
      qrCheck.type = "checkbox";
      qrCheck.name = "pm_qr_enabled";
      qrCheck.value = "1";
      qrCheck.checked = Boolean(preset.qrDefault);
      qrCheck.setAttribute("data-pay-field", "qr_enabled");
      const qrSpan = document.createElement("span");
      qrSpan.textContent = "Show scannable QR code on invoices";
      qrLabel.appendChild(qrCheck);
      qrLabel.appendChild(qrSpan);
      qrControls.appendChild(qrLabel);

      const qrUrlF = mkField(
        "Custom QR link (optional — defaults to the payment link above)",
        "url",
        "pm_qr_url",
        "qr_url",
        "",
        preset.qrPlaceholder || "https://...",
        500,
        false,
      );
      qrUrlF.wrap.classList.add("pay-qr-url-field");
      qrUrlF.wrap.setAttribute("data-pay-qr-wrap", "");
      qrUrlF.wrap.hidden = !qrCheck.checked;
      qrControls.appendChild(qrUrlF.wrap);
      item.appendChild(qrControls);

      payList.appendChild(item);
      refreshControlsAndPreview();
      if (preset.type === "custom") {
        labelF.inp.focus();
      } else if (preset.type === "zelle" || preset.type === "check" || preset.type === "cash" || preset.type === "bank") {
        noteF.inp.focus();
      } else {
        urlF.inp.focus();
      }
    }

    paySettingsRoot.querySelectorAll("[data-pay-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const currentCount = payList.querySelectorAll("[data-pay-item]").length;
        if (currentCount >= 12) return;
        createMethodRow(btn.getAttribute("data-pay-add") || "custom");
      });
    });

    payList.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      const row = target.closest("[data-pay-item]");
      if (!row) return;
      if (target.hasAttribute("data-pay-remove")) {
        row.remove();
        refreshControlsAndPreview();
        return;
      }
      const dir = target.getAttribute("data-pay-move");
      if (dir === "up" && row.previousElementSibling) {
        payList.insertBefore(row, row.previousElementSibling);
        refreshControlsAndPreview();
      } else if (dir === "down" && row.nextElementSibling) {
        payList.insertBefore(row.nextElementSibling, row);
        refreshControlsAndPreview();
      }
    });

    payList.addEventListener("input", refreshControlsAndPreview);
    payList.addEventListener("change", refreshControlsAndPreview);
    if (payInstructionsEl) payInstructionsEl.addEventListener("input", refreshControlsAndPreview);
    if (payForm) {
      payForm.addEventListener("submit", () => {
        if (payJsonInput) payJsonInput.value = JSON.stringify(readItemsFromDom());
      });
    }

    refreshControlsAndPreview();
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
  // Sort selector on the estimates & invoices list applies as soon as it changes.
  document.querySelectorAll("select[data-autosubmit]").forEach((select) => {
    select.addEventListener("change", () => {
      if (select.form) select.form.submit();
    });
  });


  // Customer e-signature preview and optional touch/mouse signature pad.
  const approvalForm = document.querySelector("[data-approval-form]");
  if (approvalForm) {
    const nameInput = approvalForm.querySelector("[data-sig-name]");
    const previewEl = approvalForm.querySelector("[data-sig-preview]");
    if (nameInput && previewEl) {
      const syncPreview = () => {
        previewEl.textContent = nameInput.value.trim();
      };
      nameInput.addEventListener("input", syncPreview);
      syncPreview();
    }

    const canvas = approvalForm.querySelector("[data-sig-pad]");
    const sigInput = approvalForm.querySelector("[data-sig-input]");
    const clearBtn = approvalForm.querySelector("[data-sig-clear]");
    if (canvas && sigInput && canvas.getContext) {
      const ctx = canvas.getContext("2d");
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#141817";
      let drawing = false;
      let hasStroke = false;

      function getPoint(ev) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / (rect.width || 1);
        const scaleY = canvas.height / (rect.height || 1);
        const src = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
        return {
          x: (src.clientX - rect.left) * scaleX,
          y: (src.clientY - rect.top) * scaleY,
        };
      }

      function startDraw(ev) {
        if (ev.cancelable) ev.preventDefault();
        drawing = true;
        const pt = getPoint(ev);
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
      }

      function moveDraw(ev) {
        if (!drawing) return;
        if (ev.cancelable) ev.preventDefault();
        const pt = getPoint(ev);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        hasStroke = true;
      }

      function endDraw() {
        if (!drawing) return;
        drawing = false;
        ctx.closePath();
        if (hasStroke) {
          try {
            sigInput.value = canvas.toDataURL("image/png");
          } catch {
            sigInput.value = "";
          }
        }
      }

      canvas.addEventListener("pointerdown", (ev) => {
        if (canvas.setPointerCapture) {
          try { canvas.setPointerCapture(ev.pointerId); } catch {}
        }
        startDraw(ev);
      });
      canvas.addEventListener("pointermove", moveDraw);
      canvas.addEventListener("pointerup", endDraw);
      canvas.addEventListener("pointercancel", endDraw);
      canvas.addEventListener("touchstart", startDraw, { passive: false });
      canvas.addEventListener("touchmove", moveDraw, { passive: false });
      canvas.addEventListener("touchend", endDraw);

      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          hasStroke = false;
          sigInput.value = "";
        });
      }

      approvalForm.addEventListener("submit", () => {
        if (hasStroke && !sigInput.value) {
          try {
            sigInput.value = canvas.toDataURL("image/png");
          } catch {
            sigInput.value = "";
          }
        }
      });
    }
  }


  // Global remove-line handler for quote & invoice builders
  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-remove-line]");
    if (!btn) return;
    const row = btn.closest("[data-line]");
    const container = row && row.parentElement;
    if (!row || !container) return;
    const allRows = container.querySelectorAll("[data-line]");
    if (allRows.length > 1) {
      row.remove();
    } else {
      row.querySelectorAll("input").forEach((inp) => {
        inp.value = inp.getAttribute("data-field") === "qty" ? "1" : "";
      });
    }
    const parentForm = container.closest("form");
    if (parentForm) parentForm.dispatchEvent(new Event("input", { bubbles: true }));
  });

  // Client picker auto-fill in quote & invoice builders
  document.querySelectorAll("[data-client-picker]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const opt = sel.options[sel.selectedIndex];
      if (!opt || !opt.value) return;
      const parentForm = sel.closest("form");
      if (!parentForm) return;
      const setField = (name, val) => {
        const el = parentForm.querySelector(`[name="${name}"]`);
        if (el && val !== undefined) el.value = val;
      };
      setField("customer_name", opt.getAttribute("data-name") || "");
      setField("customer_contact", opt.getAttribute("data-phone") || "");
      setField("customer_email", opt.getAttribute("data-email") || "");
      setField("job_site", opt.getAttribute("data-address") || "");
      parentForm.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });

  // Delete confirmation dialog
  document.addEventListener("submit", (ev) => {
    const targetForm = ev.target.closest("form[data-confirm-delete]");
    if (!targetForm) return;
    const msg = targetForm.getAttribute("data-confirm-delete") || "Are you sure you want to delete this?";
    if (!window.confirm(msg)) {
      ev.preventDefault();
    }
  });

  // Standalone & edit invoice builder line items + live total
  const invForm = document.querySelector("[data-doc-calc-form]");
  if (invForm) {
    const invLines = invForm.querySelector("[data-lines]");
    const invTotalEl = document.getElementById("live-total-display");
    function parseNum(v) {
      const n = Number.parseFloat(String(v || "").replace(/[$,%\s,]/g, ""));
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
    function recalcInv() {
      if (!invTotalEl) return;
      let sub = 0;
      invForm.querySelectorAll("[data-line]").forEach((row) => {
        const q = parseNum(row.querySelector("[data-field='qty']")?.value || "1") || 1;
        const p = parseNum(row.querySelector("[data-field='price']")?.value || "0");
        sub += Math.round(q * Math.round(p * 100));
      });
      const disc = Math.min(sub, Math.round(parseNum(invForm.querySelector("[name='discount']")?.value) * 100));
      const taxable = sub - disc;
      const taxPct = parseNum(invForm.querySelector("[name='tax_percent']")?.value);
      const tax = Math.round((taxable * taxPct) / 100);
      const total = taxable + tax;
      invTotalEl.textContent = "$" + (total / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function addInvLine(data = {}) {
      const row = document.createElement("div");
      row.className = "line-row";
      row.setAttribute("data-line", "");
      row.innerHTML =
        '<div class="line-desc-row">' +
        '<input type="text" name="item_description" data-field="description" maxlength="200" placeholder="Work or material">' +
        '<button type="button" class="line-remove-btn" data-remove-line aria-label="Remove line">&times;</button>' +
        '</div>' +
        '<div class="qty-unit-price">' +
        '<input type="text" name="item_qty" data-field="qty" inputmode="decimal" value="1">' +
        '<input type="text" name="item_unit" data-field="unit" maxlength="24" placeholder="hr, sq ft, each">' +
        '<input type="text" name="item_price" data-field="price" inputmode="decimal" placeholder="0.00">' +
        "</div>";
      if (data.description) row.querySelector("[data-field='description']").value = data.description;
      if (data.unit) row.querySelector("[data-field='unit']").value = data.unit;
      if (data.price) row.querySelector("[data-field='price']").value = data.price;
      invLines.appendChild(row);
      recalcInv();
    }
    invForm.querySelector("[data-add-line]")?.addEventListener("click", () => addInvLine());
    invForm.querySelectorAll(".saved-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const empty = [...invForm.querySelectorAll("[data-line]")].find((row) => {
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
          recalcInv();
        } else {
          addInvLine(data);
        }
      });
    });
    invForm.addEventListener("input", recalcInv);
    recalcInv();
  }

})();

  const tzSelect = document.querySelector("[data-detect-timezone]");
  if (tzSelect && !tzSelect.value) {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) {
        let found = Array.from(tzSelect.options).some((opt) => opt.value === detected);
        if (!found) {
          const opt = document.createElement("option");
          opt.value = detected;
          opt.textContent = detected;
          tzSelect.appendChild(opt);
        }
        tzSelect.value = detected;
      }
    } catch {
      // Leave unset; the server falls back safely.
    }
  }

  const addPm = document.querySelector("[data-wizard-add-pm]");
  if (addPm) {
    addPm.addEventListener("click", () => {
      const list = document.querySelector("[data-wizard-pm-list]");
      const countInput = document.querySelector("[data-wizard-pm-count]");
      if (!list || !countInput) return;
      const rows = list.querySelectorAll(".wizard-pm-row");
      if (rows.length >= 12) return;
      const idx = rows.length;
      const clone = rows[rows.length - 1].cloneNode(true);
      clone.querySelectorAll("input, select").forEach((el) => {
        const name = el.getAttribute("name") || "";
        el.setAttribute("name", name.replace(/_\d+$/, "_" + idx));
        if (el.type === "checkbox") el.checked = false;
        else if (el.tagName === "SELECT") el.selectedIndex = 0;
        else if (name.startsWith("pm_id_")) el.value = "wiz_" + (idx + 1);
        else el.value = "";
      });
      const head = clone.querySelector(".wizard-pm-row-head strong");
      if (head) head.textContent = "Payment option " + (idx + 1);
      list.insertBefore(clone, countInput);
      countInput.value = String(idx + 1);
    });
  }

  document.querySelectorAll("[data-logo-form]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      const fileInput = form.querySelector("[data-logo-file]");
      const dataInput = form.querySelector("[data-logo-data]");
      const file = fileInput && fileInput.files && fileInput.files[0];
      if (!file || !dataInput) return;
      event.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        dataInput.value = String(reader.result || "");
        fileInput.disabled = true;
        form.enctype = "application/x-www-form-urlencoded";
        form.submit();
      };
      reader.readAsDataURL(file);
    });
  });


(function () {
  var KEY = "kq_generator_draft";
  var CLEAR = "kq_generator_clear_after_save";

  function clip(value, max) {
    return String(value == null ? "" : value).slice(0, max);
  }
  function num(value) {
    var n = Number(String(value || "").replace(/,/g, "").replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(n) ? n : 0;
  }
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
      return true;
    } catch (e) {
      return false;
    }
  }

  function cookieClear(name) {
    try { document.cookie = name + "=; Path=/; Max-Age=0; SameSite=Lax"; } catch (e) {}
  }

  function takeHashDraft() {
    var hash = String(location.hash || "");
    if (hash.indexOf("#gd=") !== 0) return "";
    var raw = "";
    try { raw = decodeURIComponent(hash.slice(4)); } catch (e) { raw = ""; }
    if (!raw || raw.length > 20000) return "";
    var localOk = false;
    var sessionOk = false;
    try { localStorage.setItem(KEY, raw); localOk = true; } catch (e) {}
    try { sessionStorage.setItem(KEY, raw); sessionOk = true; } catch (e) {}
    if (!localOk && !sessionOk) cookieSet(KEY, raw);
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    return raw;
  }

  function readDraftRaw() {
    var fromHash = takeHashDraft();
    if (fromHash) return fromHash;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) return raw;
    } catch (e) {}
    try {
      var sess = sessionStorage.getItem(KEY);
      if (sess) return sess;
    } catch (e) {}
    return cookieGet(KEY);
  }

  function clearDraft() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    cookieClear(KEY);
  }

  function readDraft() {
    try {
      var raw = readDraftRaw();
      if (!raw || raw.length > 20000) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.items) || parsed.items.length > 30) return null;
      var items = parsed.items.map(function (it) {
        return {
          description: clip(it && it.description, 200),
          qty: clip(it && it.qty, 16),
          unit: clip(it && it.unit, 24),
          price: clip(it && it.price, 16),
        };
      });
      return {
        trade: clip(parsed.trade, 40),
        businessName: clip(parsed.businessName, 120),
        items: items,
        notIncluded: clip(parsed.notIncluded, 500),
        depositPercent: clip(parsed.depositPercent, 6),
      };
    } catch (e) {
      return null;
    }
  }

  var draft = readDraft();
  var path = location.pathname;

  if (path === "/estimates/new" && new URLSearchParams(location.search).get("from") === "generator" && draft) {
    var form = document.querySelector("[data-estimate-form]");
    if (form) {
      var lines = form.querySelector("[data-lines]");
      var addBtn = form.querySelector("[data-add-line]");
      if (lines && draft.items.length) {
        lines.replaceChildren();
        draft.items.forEach(function (it) {
          if (addBtn) addBtn.click();
          var row = lines.querySelector("[data-line]:last-child");
          if (!row) return;
          var desc = row.querySelector("[data-field='description']");
          var qty = row.querySelector("[data-field='qty']");
          var unit = row.querySelector("[data-field='unit']");
          var price = row.querySelector("[data-field='price']");
          if (desc) desc.value = it.description;
          if (qty) qty.value = it.qty || "1";
          if (unit) unit.value = it.unit;
          if (price) price.value = it.price;
        });
      }
      if (form.not_included) form.not_included.value = draft.notIncluded;
      if (form.job_title && !form.job_title.value && draft.trade) {
        form.job_title.value = draft.trade.replace(/-/g, " ");
      }
      if (form.deposit) {
        var subtotal = 0;
        draft.items.forEach(function (it) { subtotal += num(it.qty) * num(it.price); });
        var pct = num(draft.depositPercent);
        if (pct > 0) form.deposit.value = (Math.round(subtotal * pct) / 100).toFixed(2);
      }
      form.addEventListener("submit", function () {
        try { sessionStorage.setItem(CLEAR, "1"); } catch (e) {}
      });
      try { sessionStorage.setItem("kq_generator_prefilled", "1"); } catch (e) {}
      var replace = history.replaceState.bind(history);
      history.replaceState = function () {
        var result = replace.apply(history, arguments);
        if (/^\/estimates\/\d+\/edit$/.test(location.pathname)) {
          try {
            clearDraft();
            sessionStorage.removeItem("kq_generator_prefilled");
          } catch (e) {}
        }
        return result;
      };
      form.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  if (/^\/estimates\/\d+/.test(path)) {
    try {
      if (sessionStorage.getItem(CLEAR) === "1") {
        clearDraft();
        sessionStorage.removeItem(CLEAR);
      }
    } catch (e) {}
  }

  function offer(anchor) {
    if (!draft || !anchor) return;
    anchor.hidden = false;
  }

  var setupOffer = document.querySelector("[data-generator-draft-offer]");
  if (setupOffer && draft) setupOffer.hidden = false;

  var dashOffer = document.querySelector("[data-generator-draft-dashboard]");
  if (dashOffer && draft) dashOffer.hidden = false;

  var firstQuote = document.querySelector("[data-generator-first-quote]");
  if (firstQuote && draft) firstQuote.setAttribute("href", "/estimates/new?from=generator");

  var setupBiz = document.querySelector('form[action="/setup/step/1"] input[name="business_name"], input[name="business_name"]');
  if (path === "/setup" && draft && draft.businessName && setupBiz) {
    setupBiz.value = draft.businessName;
  }
})();

(function () {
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
  function cookieSet(name, value, maxAge) {
    try {
      document.cookie = name + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=" + maxAge + "; SameSite=Lax";
    } catch (e) {}
  }

  var field = document.querySelector("[data-generator-draft-field]");
  if (field) {
    var raw = "";
    var hash = String(location.hash || "");
    if (hash.indexOf("#gd=") === 0) {
      try { raw = decodeURIComponent(hash.slice(4)); } catch (e) { raw = ""; }
    }
    if (!raw) {
      try { raw = localStorage.getItem("kq_generator_draft") || ""; } catch (e) {}
    }
    if (!raw) {
      try { raw = sessionStorage.getItem("kq_generator_draft") || ""; } catch (e) {}
    }
    if (!raw) raw = cookieGet("kq_generator_draft");
    var storageOk = false;
    try { localStorage.setItem("__kq_probe__", "1"); localStorage.removeItem("__kq_probe__"); storageOk = true; } catch (e) {}
    if (!storageOk) {
      try { sessionStorage.setItem("__kq_probe__", "1"); sessionStorage.removeItem("__kq_probe__"); storageOk = true; } catch (e) {}
    }
    if (!storageOk && raw && raw.length <= 20000) field.value = raw;
  }

  var refField = document.querySelector('[data-source-field="ref"]');
  var params = new URLSearchParams(location.search || "");
  var urlRef = String(params.get("ref") || "").trim().toLowerCase();
  if (urlRef && /^[a-z0-9]{6,16}$/.test(urlRef)) {
    var existing = "";
    try { existing = localStorage.getItem("kq_ref") || ""; } catch (e) {}
    if (!existing) existing = cookieGet("kq_ref");
    if (!existing) {
      existing = urlRef;
      try { localStorage.setItem("kq_ref", existing); } catch (e) {}
      cookieSet("kq_ref", existing, 60 * 60 * 24 * 90);
    }
  }
  if (refField && !refField.value) {
    var storedRef = "";
    try { storedRef = localStorage.getItem("kq_ref") || ""; } catch (e) {}
    if (!storedRef) storedRef = cookieGet("kq_ref");
    if (!storedRef && urlRef && /^[a-z0-9]{6,16}$/.test(urlRef)) storedRef = urlRef;
    if (storedRef) refField.value = storedRef;
  }
  document.querySelectorAll('a[href="/signup"], a[href^="/signup?"]').forEach(function (link) {
    var stored = "";
    try { stored = localStorage.getItem("kq_ref") || ""; } catch (e) {}
    if (!stored) stored = cookieGet("kq_ref");
    if (!stored) return;
    try {
      var href = new URL(link.getAttribute("href"), location.origin);
      if (!href.searchParams.get("ref")) href.searchParams.set("ref", stored);
      link.setAttribute("href", href.pathname + href.search);
    } catch (e) {}
  });
})();

(function () {
  document.querySelectorAll("[data-referral-native]").forEach(function (btn) {
    if (typeof navigator.share === "function") btn.hidden = false;
  });
  document.querySelectorAll("[data-referral-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var link = btn.getAttribute("data-referral-link") || "";
      var done = function (ok) {
        var old = "Copy link";
        btn.textContent = ok ? "Copied" : old;
        if (!ok) window.prompt("Copy this link", link);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(function () { done(true); }, function () { done(fallbackReferralCopy(link)); });
      } else {
        done(fallbackReferralCopy(link));
      }
    });
  });
  function fallbackReferralCopy(text) {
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
      return Boolean(ok);
    } catch (e) {
      return false;
    }
  }
  document.querySelectorAll("[data-referral-native]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-referral-text") || "";
      if (typeof navigator.share !== "function") return;
      navigator.share({ title: "KovaQuote", text: text }).catch(function () {});
    });
  });
  document.querySelectorAll("[data-referral-dismiss]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var card = btn.closest("[data-referral-share]");
      if (card) card.hidden = true;
      fetch("/settings/referral-dismiss", { method: "POST", credentials: "same-origin" }).catch(function () {});
    });
  });

  document.querySelectorAll("[data-print]").forEach(function (btn) {
    btn.addEventListener("click", function (event) {
      var ua = navigator.userAgent || "";
      var inApp = /FBAN|FBAV|FB_IAB|Instagram/i.test(ua);
      if (!inApp && typeof window.print === "function") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      var note = document.getElementById("print-fallback-note");
      if (!note) {
        note = document.createElement("p");
        note.id = "print-fallback-note";
        note.className = "page-lead no-print";
        note.setAttribute("role", "status");
        btn.parentNode.insertBefore(note, btn.nextSibling);
      }
      note.textContent = "This browser cannot open the print dialog. Open this page in Safari or Chrome to print or save a PDF.";
    }, true);
  });
})();
