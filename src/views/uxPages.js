import { escapeHtml } from "../lib/security.js";
import { formatCents, formatCentsPlain, formatTaxPercent } from "../lib/money.js";
import { icon, layout, invoiceDisplayNumber } from "./html.js";

export function renderOnboardingChecklist(onboarding) {
  if (!onboarding || !Array.isArray(onboarding.steps)) return "";
  const { steps, completedCount, totalSteps, allDone, dismissed } = onboarding;
  const pct = Math.round((completedCount / Math.max(1, totalSteps)) * 100);

  if (dismissed) {
    return `<section class="card onboarding-collapsed" data-onboarding-collapsed>
      <div class="onboarding-collapsed-row">
        <div>
          <strong>Setup guide (${completedCount}/${totalSteps} complete)</strong>
          <span class="muted"> · Follow the 5-step quote-to-paid workflow anytime.</span>
        </div>
        <div class="action-row-inline">
          <a href="/setup?step=1" class="btn btn-primary btn-sm">Open Setup Wizard</a>
          <form method="POST" action="/onboarding/toggle">
            <input type="hidden" name="dismissed" value="0">
            <button type="submit" class="btn btn-secondary btn-sm">Show setup guide</button>
          </form>
        </div>
      </div>
    </section>`;
  }

  const nextStep = steps.find((s) => !s.done) || null;
  const stepRows = steps
    .map((s) => {
      const isCurrent = nextStep && nextStep.key === s.key;
      return `<li class="onboarding-step ${s.done ? "is-done" : ""} ${isCurrent ? "is-current" : ""}" data-step="${escapeHtml(s.key)}">
        <div class="onboarding-step-num num" aria-hidden="true">${s.done ? icon("check", "icon icon-sm") : s.num}</div>
        <div class="onboarding-step-body">
          <div class="onboarding-step-title">
            <strong>Step ${s.num}: ${escapeHtml(s.title)}</strong>
            ${s.done ? '<span class="onboarding-badge done">Done</span>' : isCurrent ? '<span class="onboarding-badge next">Up next</span>' : ""}
          </div>
          <p class="onboarding-step-why">${escapeHtml(s.why)}</p>
        </div>
        <div class="onboarding-step-action">
          <a href="${escapeHtml(s.href)}" class="btn ${isCurrent ? "btn-primary" : "btn-secondary"} btn-sm">${escapeHtml(s.cta)}</a>
        </div>
      </li>`;
    })
    .join("");

  return `<section class="card onboarding-card" data-onboarding-card aria-label="Step-by-step setup guide">
    <div class="onboarding-head">
      <div>
        <div class="onboarding-kicker">${allDone ? "All 5 steps complete" : `Step-by-step workflow · ${completedCount} of ${totalSteps} done`}</div>
        <h2 class="onboarding-title">${allDone ? "Your KovaQuote workflow is ready" : "How KovaQuote works — 5 clear steps"}</h2>
      </div>
      <div class="action-row-inline">
        <a href="/setup" class="btn btn-primary btn-sm">Setup Wizard</a>
        <form method="POST" action="/onboarding/toggle">
          <input type="hidden" name="dismissed" value="1">
          <button type="submit" class="btn btn-secondary btn-sm">${allDone ? "Collapse guide" : "Hide for now"}</button>
        </form>
      </div>
    </div>
    <div class="onboarding-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Setup progress">
      <div class="onboarding-progress-fill" style="width:${pct}%"></div>
    </div>
    <ol class="onboarding-steps">${stepRows}</ol>
  </section>`;
}

export function renderQuoteStageBar(estimate) {
  const status = estimate.status;
  const invPaid = estimate.invoice_status === "paid" && estimate.invoice_paid_at;
  const stageIndex =
    status === "draft"
      ? 0
      : status === "sent" || status === "changes_requested" || status === "declined"
        ? 1
        : status === "accepted"
          ? 2
          : status === "invoiced"
            ? invPaid
              ? 4
              : 3
            : 0;

  const stages = [
    { num: 1, label: "Draft" },
    { num: 2, label: "Sent" },
    { num: 3, label: "Approved" },
    { num: 4, label: "Invoiced" },
    { num: 5, label: "Paid" },
  ];

  const barHtml = stages
    .map((st, idx) => {
      const state = idx < stageIndex ? "done" : idx === stageIndex ? "current" : "upcoming";
      return `<div class="stage-step is-${state}">
        <span class="stage-dot num">${idx < stageIndex ? icon("check", "icon icon-sm") : st.num}</span>
        <span class="stage-label">${st.label}</span>
      </div>`;
    })
    .join("");

  let nextTitle = "Next step";
  let nextText = "";
  let nextCta = "";

  if (status === "draft") {
    nextTitle = "What happens next: Send this quote to your client";
    nextText = "Copy or text the link below. Your client can review every line item and e-sign in their browser with no account.";
    nextCta = `<form method="POST" action="/estimates/${estimate.id}/send" style="display:inline"><button type="submit" class="btn btn-primary">Mark as sent &amp; open link</button></form>`;
  } else if (status === "sent") {
    nextTitle = "What happens next: Waiting on client approval";
    nextText = "Your client link is live. Copy and resend the link anytime, or edit the quote if the scope changes.";
    nextCta = `<button type="button" class="btn btn-primary" data-copy-link="/e/${escapeHtml(estimate.share_token)}">${icon("copy", "icon icon-sm")}<span>Copy client link</span></button>`;
  } else if (status === "changes_requested") {
    nextTitle = "What happens next: Update the quote and resend";
    nextText = "Your client requested changes. Edit the line items or notes and send them the same link to approve.";
    nextCta = `<a href="/estimates/${estimate.id}/edit" class="btn btn-primary">Edit quote now</a>`;
  } else if (status === "declined") {
    nextTitle = "Quote declined";
    nextText = "You can edit this quote to reopen it as a draft, duplicate it for a revised option, or delete it.";
    nextCta = `<a href="/estimates/${estimate.id}/edit" class="btn btn-primary">Edit &amp; reopen</a>`;
  } else if (status === "accepted") {
    nextTitle = "What happens next: Turn this approved quote into an invoice";
    nextText = "Your client approved this quote. Convert it to an invoice in one tap with all your direct payment options (0% cut).";
    nextCta = `<form method="POST" action="/estimates/${estimate.id}/convert" style="display:inline"><button type="submit" class="btn btn-primary">Turn into invoice ${icon("arrowRight", "icon icon-sm")}</button></form>`;
  } else if (status === "invoiced" && estimate.invoice_id) {
    nextTitle = invPaid ? "Job complete & paid" : "What happens next: Collect payment & mark paid";
    nextText = invPaid
      ? "This quote was converted to an invoice and marked paid."
      : "Open the invoice to send the payment link, print/save a PDF, or mark it paid once your client pays you directly.";
    nextCta = `<a href="/invoices/${estimate.invoice_id}" class="btn btn-primary">${invPaid ? "View paid invoice" : "Open invoice"}</a>`;
  }

  return `<section class="card stage-card no-print" aria-label="Quote progress">
    <div class="stage-bar">${barHtml}</div>
    <div class="next-callout">
      <div class="next-callout-copy">
        <strong>${escapeHtml(nextTitle)}</strong>
        <p>${escapeHtml(nextText)}</p>
      </div>
      ${nextCta ? `<div class="next-callout-action">${nextCta}</div>` : ""}
    </div>
  </section>`;
}

export function renderInvoiceStageBar(invoice) {
  const paid = invoice.status === "paid" && invoice.paid_at;
  const stageIndex = paid ? 2 : invoice.sent_at ? 1 : 0;
  const stages = [
    { num: 1, label: "Created" },
    { num: 2, label: "Sent" },
    { num: 3, label: "Paid" },
  ];
  const barHtml = stages
    .map((st, idx) => {
      const state = idx < stageIndex ? "done" : idx === stageIndex ? "current" : "upcoming";
      return `<div class="stage-step is-${state}">
        <span class="stage-dot num">${idx < stageIndex ? icon("check", "icon icon-sm") : st.num}</span>
        <span class="stage-label">${st.label}</span>
      </div>`;
    })
    .join("");

  const nextTitle = paid
    ? "Paid in full"
    : invoice.sent_at
      ? "What happens next: Collect direct payment & mark paid"
      : "What happens next: Send the invoice link to your client";
  const nextText = paid
    ? "This invoice is marked paid. You can print/save a PDF receipt or reopen it as unpaid if needed."
    : "Your client pays you directly using any payment link or method you listed (0% invoice cut). Once received, tap Mark as paid.";
  const nextCta = paid
    ? `<button type="button" class="btn btn-secondary" data-print>${icon("printer", "icon icon-sm")}<span>Print / Save PDF</span></button>`
    : `<form method="POST" action="/invoices/${invoice.id}/mark-paid" style="display:inline"><button type="submit" class="btn btn-primary">${icon("check", "icon icon-sm")}<span>Mark as paid</span></button></form>`;

  return `<section class="card stage-card no-print" aria-label="Invoice progress">
    <div class="stage-bar">${barHtml}</div>
    <div class="next-callout">
      <div class="next-callout-copy">
        <strong>${escapeHtml(nextTitle)}</strong>
        <p>${escapeHtml(nextText)}</p>
      </div>
      <div class="next-callout-action">${nextCta}</div>
    </div>
  </section>`;
}

export function renderClientPicker(clients, selectedClientId) {
  if (!clients || clients.length === 0) {
    return `<div class="field-helper-bar">
      <span class="muted">Save repeat customers in <a href="/clients">Clients</a> to auto-fill details in one tap.</span>
    </div>`;
  }
  const options = clients
    .map(
      (c) =>
        `<option value="${c.id}"${Number(selectedClientId) === c.id ? " selected" : ""} data-name="${escapeHtml(c.name)}" data-phone="${escapeHtml(c.phone || "")}" data-email="${escapeHtml(c.email || "")}" data-address="${escapeHtml(c.address || "")}">${escapeHtml(c.name)}${c.phone ? ` · ${escapeHtml(c.phone)}` : ""}</option>`,
    )
    .join("");
  return `<div class="field">
    <label for="client_id">Saved client (optional — auto-fills below)</label>
    <select id="client_id" name="client_id" data-client-picker>
      <option value="">Type a new customer below…</option>
      ${options}
    </select>
  </div>`;
}

export function renderClientsPage({ user, clients, notice = "", error = "", submitted = null, query = "" }) {
  const q = String(query || "").trim().toLowerCase();
  if (q) clients = clients.filter((c) => [c.name, c.phone, c.email, c.address, c.notes].join(" ").toLowerCase().includes(q));
  const src = submitted || {};
  const listHtml =
    clients.length === 0 && q
      ? `<div class="card empty-state">
          <h2>No matching clients found</h2>
          <p><a href="/clients">Clear search</a></p>
        </div>`
      : clients.length === 0
      ? `<div class="card empty-state">
          <h2>Save your repeat clients</h2>
          <p class="page-lead">Add a client once to auto-fill their name, phone, email, and job address on any new quote or invoice.</p>
          <a href="#add-client-form" class="btn btn-primary">${icon("plus")}<span>Add your first client</span></a>
        </div>`
      : `<div class="record-list">${clients
          .map(
            (c) => `<article class="record-card" data-client-id="${c.id}">
              <div class="record-top">
                <div class="record-customer"><a href="/clients/${c.id}/edit">${escapeHtml(c.name)}</a></div>
                <div class="muted num">${c.estimate_count} quote${c.estimate_count === 1 ? "" : "s"} · ${c.invoice_count} invoice${c.invoice_count === 1 ? "" : "s"}</div>
              </div>
              <div class="record-job">
                ${[c.phone, c.email, c.address].filter(Boolean).map(escapeHtml).join(" · ") || "No contact details added yet"}
              </div>
              ${c.notes ? `<div class="muted" style="font-size:13px;margin-top:4px;">${escapeHtml(c.notes)}</div>` : ""}
              <div class="record-bottom">
                <div class="action-row-inline">
                  <a href="/estimates/new?client_id=${c.id}" class="copper-action">New quote</a>
                  <a href="/invoices/new?client_id=${c.id}" class="copper-action">New invoice</a>
                  <a href="/clients/${c.id}/edit" class="copper-action">Edit</a>
                </div>
                <form method="POST" action="/clients/${c.id}/delete" data-confirm-delete="Delete client ${escapeHtml(c.name)}? Existing quotes and invoices will keep their customer details.">
                  <button type="submit" class="btn btn-danger-ghost btn-sm">Delete</button>
                </form>
              </div>
            </article>`,
          )
          .join("")}</div>`;

  const body = `
    <form method="GET" action="/clients" class="search-bar" role="search">
      <label class="sr-only" for="client_q">Search clients</label>
      <input id="client_q" type="search" name="q" value="${escapeHtml(query || "")}" placeholder="Search clients">
      <button class="btn btn-secondary" type="submit">Search</button>
    </form>
    <div class="workspace-head">
      <div>
        <h1>Clients</h1>
        <p class="page-lead">Your customer directory. Pick any saved client when creating a quote or invoice to fill in their details automatically.</p>
      </div>
    </div>
    ${notice ? `<div class="banner banner-green" role="status">${escapeHtml(notice)}</div>` : ""}
    ${error ? `<div class="banner banner-red" role="alert">${escapeHtml(error)}</div>` : ""}
    <section class="card" id="add-client-form">
      <h2 class="card-title">Add a client</h2>
      <form method="POST" action="/clients">
        <div class="field-grid-2">
          <div class="field"><label for="c_name">Client name</label><input id="c_name" name="name" maxlength="120" required value="${escapeHtml(src.name || "")}" placeholder="e.g. Jordan Rivera"></div>
          <div class="field"><label for="c_phone">Phone number</label><input id="c_phone" name="phone" type="tel" maxlength="120" value="${escapeHtml(src.phone || "")}" placeholder="(555) 234-5678"></div>
        </div>
        <div class="field-grid-2">
          <div class="field"><label for="c_email">Email</label><input id="c_email" name="email" type="email" maxlength="200" value="${escapeHtml(src.email || "")}" placeholder="jordan@example.com"></div>
          <div class="field"><label for="c_address">Job site / address</label><input id="c_address" name="address" maxlength="240" value="${escapeHtml(src.address || "")}" placeholder="124 Oak St, Austin TX"></div>
        </div>
        <div class="field"><label for="c_notes">Notes (optional)</label><textarea id="c_notes" name="notes" maxlength="1000" placeholder="Gate code, preferred contact method, billing notes…">${escapeHtml(src.notes || "")}</textarea></div>
        <button type="submit" class="btn btn-primary">${icon("plus")}<span>Save client</span></button>
      </form>
    </section>
    ${listHtml}`;
  return layout({ title: "Clients", user, activeNav: "clients", body });
}

export function renderClientEditPage({ user, client, error = "", submitted = null }) {
  const src = submitted || client;
  const body = `
    <div class="page-head">
      <a href="/clients" class="back-link">${icon("arrowLeft", "icon icon-sm")} All clients</a>
      <h1>Edit client</h1>
      <p class="page-lead">Update contact details or notes for ${escapeHtml(client.name)}.</p>
    </div>
    ${error ? `<div class="banner banner-red" role="alert">${escapeHtml(error)}</div>` : ""}
    <section class="card">
      <form method="POST" action="/clients/${client.id}/edit">
        <div class="field"><label for="ce_name">Client name</label><input id="ce_name" name="name" maxlength="120" required value="${escapeHtml(src.name || "")}"></div>
        <div class="field"><label for="ce_phone">Phone number</label><input id="ce_phone" name="phone" type="tel" maxlength="120" value="${escapeHtml(src.phone || "")}"></div>
        <div class="field"><label for="ce_email">Email</label><input id="ce_email" name="email" type="email" maxlength="200" value="${escapeHtml(src.email || "")}"></div>
        <div class="field"><label for="ce_address">Job site / address</label><input id="ce_address" name="address" maxlength="240" value="${escapeHtml(src.address || "")}"></div>
        <div class="field"><label for="ce_notes">Notes</label><textarea id="ce_notes" name="notes" maxlength="1000">${escapeHtml(src.notes || "")}</textarea></div>
        <div class="btn-stack">
          <button type="submit" class="btn btn-primary btn-full">Save changes</button>
          <a href="/clients" class="btn btn-secondary btn-full">Cancel</a>
        </div>
      </form>
    </section>
    <section class="card danger-zone">
      <h2 class="card-title">Delete client</h2>
      <p class="page-lead">Deleting removes this client from your directory. Any existing quotes or invoices keep their saved customer name and details.</p>
      <form method="POST" action="/clients/${client.id}/delete" data-confirm-delete="Delete client ${escapeHtml(client.name)}? Existing quotes and invoices will stay intact.">
        <button type="submit" class="btn btn-danger btn-full">Delete client</button>
      </form>
    </section>`;
  return layout({ title: `Edit ${client.name}`, user, activeNav: "clients", body, narrow: true });
}

export function renderServicesPage({ user, savedItems, notice = "", error = "", submitted = null, editItem = null }) {
  const src = submitted || {};
  const listHtml =
    savedItems.length === 0
      ? `<div class="card empty-state">
          <h2>Build your price book</h2>
          <p class="page-lead">Save your standard services and rates once. When you write a quote or invoice, tap a saved service to insert it with one click.</p>
          <a href="#add-service-form" class="btn btn-primary">${icon("plus")}<span>Add your first saved service</span></a>
        </div>`
      : `<div class="record-list">${savedItems
          .map((s) => {
            const isEditing = editItem && editItem.id === s.id;
            if (isEditing) {
              return `<article class="card" data-saved-item-id="${s.id}">
                <h3 class="card-title">Edit saved service</h3>
                <form method="POST" action="/services/${s.id}/edit">
                  <div class="field"><label for="edit_desc_${s.id}">Service description</label><input id="edit_desc_${s.id}" name="description" maxlength="160" required value="${escapeHtml(s.description)}"></div>
                  <div class="field-grid-2">
                    <div class="field"><label for="edit_unit_${s.id}">Unit</label><input id="edit_unit_${s.id}" name="unit" maxlength="24" value="${escapeHtml(s.unit || "")}" placeholder="hr, sq ft, job, each"></div>
                    <div class="field"><label for="edit_price_${s.id}">Rate ($)</label><input id="edit_price_${s.id}" name="price" inputmode="decimal" required value="${formatCentsPlain(s.unit_price_cents)}"></div>
                  </div>
                  <div class="action-row-inline">
                    <button type="submit" class="btn btn-primary btn-sm">Save changes</button>
                    <a href="/services" class="btn btn-secondary btn-sm">Cancel</a>
                  </div>
                </form>
              </article>`;
            }
            return `<article class="record-card" data-saved-item-id="${s.id}">
              <div class="record-top">
                <div class="record-customer"><strong>${escapeHtml(s.description)}</strong></div>
                <div class="record-amount num">${formatCents(s.unit_price_cents)}${s.unit ? ` / ${escapeHtml(s.unit)}` : ""}</div>
              </div>
              <div class="record-bottom">
                <a href="/services?edit=${s.id}" class="copper-action">Edit rate</a>
                <form method="POST" action="/services/${s.id}/delete" data-confirm-delete="Delete saved service ${escapeHtml(s.description)}?">
                  <button type="submit" class="btn btn-danger-ghost btn-sm">Delete</button>
                </form>
              </div>
            </article>`;
          })
          .join("")}</div>`;

  const body = `
    <div class="workspace-head">
      <div>
        <h1>Saved services &amp; rates</h1>
        <p class="page-lead">Your reusable price book. Tap any saved service inside the quote or invoice builder to insert it immediately.</p>
      </div>
    </div>
    ${notice ? `<div class="banner banner-green" role="status">${escapeHtml(notice)}</div>` : ""}
    ${error ? `<div class="banner banner-red" role="alert">${escapeHtml(error)}</div>` : ""}
    <section class="card" id="add-service-form">
      <h2 class="card-title">Add a saved service</h2>
      <form method="POST" action="/services">
        <div class="field"><label for="svc_description">Service or material description</label><input id="svc_description" name="description" maxlength="160" required value="${escapeHtml(src.description || "")}" placeholder="e.g. Standard house wash, Hourly labor, Drain clearing"></div>
        <div class="field-grid-2">
          <div class="field"><label for="svc_unit">Unit (optional)</label><input id="svc_unit" name="unit" maxlength="24" value="${escapeHtml(src.unit || "")}" placeholder="hr, sq ft, visit, each"></div>
          <div class="field"><label for="svc_price">Rate ($)</label><input id="svc_price" name="price" inputmode="decimal" required value="${escapeHtml(src.price || "")}" placeholder="150.00"></div>
        </div>
        <button type="submit" class="btn btn-primary">${icon("plus")}<span>Save service</span></button>
      </form>
    </section>
    ${listHtml}`;
  return layout({ title: "Saved services", user, activeNav: "services", body });
}

function invoiceLineEditor(items) {
  const rows = (items && items.length ? items : [{ description: "", qty: "1", unit: "", price: "" }])
    .map((it, idx) => {
      const qty = it.raw ? it.qty : it.qty_thousandths != null ? String(it.qty_thousandths / 1000) : it.qty || "1";
      const unit = it.raw ? it.unit : it.unit || "";
      const price = it.raw ? it.price : it.unit_price_cents ? formatCentsPlain(it.unit_price_cents) : it.price || "";
      return `<div class="line-row" data-line>
        <div class="line-desc-row">
          <input type="text" name="item_description" data-field="description" maxlength="200" placeholder="Work or material" value="${escapeHtml(it.description || "")}" aria-label="Item ${idx + 1} description">
          <button type="button" class="line-remove-btn" data-remove-line aria-label="Remove line">&times;</button>
        </div>
        <div class="qty-unit-price">
          <input type="text" name="item_qty" data-field="qty" inputmode="decimal" value="${escapeHtml(qty)}" aria-label="Item ${idx + 1} quantity">
          <input type="text" name="item_unit" data-field="unit" maxlength="24" placeholder="hr, sq ft, each" value="${escapeHtml(unit)}" aria-label="Item ${idx + 1} unit">
          <input type="text" name="item_price" data-field="price" inputmode="decimal" placeholder="0.00" value="${escapeHtml(price)}" aria-label="Item ${idx + 1} price">
        </div>
      </div>`;
    })
    .join("");
  return rows;
}

export function renderInvoiceBuilderPage({ user, invoice, savedItems = [], clients = [], error = "", submitted = null, prefillClient = null }) {
  const invoiceDefaults = !submitted && !invoice
    ? {
        tax_percent: user?.default_tax_bps ? formatTaxPercent(user.default_tax_bps) : "",
        notes: user?.default_terms || "",
        payment_instructions: user?.payment_instructions || "",
      }
    : {};
  const src = submitted || invoice || {
    ...invoiceDefaults,
    ...(prefillClient
      ? {
          client_id: prefillClient.id,
          customer_name: prefillClient.name,
          customer_contact: prefillClient.phone,
          customer_email: prefillClient.email,
          job_site: prefillClient.address,
        }
      : {}),
  };
  const items = submitted?.items || invoice?.items || [];
  const isEdit = Boolean(invoice);
  const customLinkItem = Array.isArray(invoice?.payment_methods?.items)
    ? invoice.payment_methods.items.find((m) => m.id === "invoice_custom_link")
    : null;
  const chips = savedItems
    .map(
      (s) =>
        `<button type="button" class="saved-chip" data-desc="${escapeHtml(s.description)}" data-unit="${escapeHtml(s.unit)}" data-price="${formatCentsPlain(s.unit_price_cents)}">${escapeHtml(s.description)} · ${formatCents(s.unit_price_cents)}${s.unit ? ` / ${escapeHtml(s.unit)}` : ""}</button>`,
    )
    .join("");

  const discountVal =
    src.discount != null && src.discount !== ""
      ? src.discount
      : invoice?.discount_cents
        ? formatCentsPlain(invoice.discount_cents)
        : "";
  const depositVal =
    src.deposit != null && src.deposit !== ""
      ? src.deposit
      : invoice?.deposit_cents
        ? formatCentsPlain(invoice.deposit_cents)
        : "";
  const taxVal =
    src.tax_percent != null
      ? src.tax_percent
      : invoice
        ? formatTaxPercent(invoice.tax_rate_bps)
        : "";

  const body = `
    <div class="page-head">
      <a href="${isEdit ? `/invoices/${invoice.id}` : "/?filter=invoices"}" class="back-link">${icon("arrowLeft", "icon icon-sm")} ${isEdit ? `Invoice #${invoiceDisplayNumber(invoice)}` : "Invoices"}</a>
      <h1>${isEdit ? `Edit invoice #${invoiceDisplayNumber(invoice)}` : "New standalone invoice"}</h1>
      <p class="page-lead">${isEdit ? "Update line items, due date, notes, payment options, or status." : "Create an invoice directly without needing a quote first. Your customer pays you directly with a 0% invoice cut."}</p>
    </div>
    ${error ? `<div class="banner banner-red" role="alert">${escapeHtml(error)}</div>` : ""}
    <form method="POST" action="${isEdit ? `/invoices/${invoice.id}/save` : "/invoices/save"}" data-doc-calc-form>
      <section class="card">
        <h2 class="card-title">Client &amp; job details</h2>
        ${renderClientPicker(clients, src.client_id)}
        <div class="field"><label for="inv_customer_name">Customer name</label><input id="inv_customer_name" name="customer_name" maxlength="120" required value="${escapeHtml(src.customer_name || "")}"></div>
        <div class="field-grid-2">
          <div class="field"><label for="inv_customer_contact">Phone number</label><input id="inv_customer_contact" name="customer_contact" type="tel" inputmode="tel" maxlength="120" value="${escapeHtml(src.customer_contact || "")}" placeholder="For texting the link"></div>
          <div class="field"><label for="inv_customer_email">Email</label><input id="inv_customer_email" name="customer_email" type="email" inputmode="email" maxlength="200" value="${escapeHtml(src.customer_email || "")}" placeholder="For emailing the link"></div>
        </div>
        <div class="field"><label for="inv_job_site">Job site (optional)</label><input id="inv_job_site" name="job_site" maxlength="240" value="${escapeHtml(src.job_site || "")}" placeholder="124 Oak St, Austin TX"></div>
        <div class="field"><label for="inv_job_title">Job / service title</label><input id="inv_job_title" name="job_title" maxlength="160" value="${escapeHtml(src.job_title || "")}" placeholder="What this invoice is for"></div>
      </section>
      ${chips ? `<div class="saved-chip-row">${chips}</div>` : ""}
      <section class="card">
        <h2 class="card-title">Line items</h2>
        <div data-lines>${invoiceLineEditor(items)}</div>
        <button type="button" class="btn btn-secondary" data-add-line>Add line</button>
      </section>
      <section class="card">
        <h2 class="card-title">Totals, due date &amp; notes</h2>
        <div class="field-grid-2">
          <div class="field"><label for="inv_discount">Discount ($)</label><input id="inv_discount" name="discount" inputmode="decimal" value="${escapeHtml(discountVal)}" placeholder="0.00"></div>
          <div class="field"><label for="inv_tax_percent">Tax %</label><input id="inv_tax_percent" name="tax_percent" type="number" step="0.001" min="0" max="50" inputmode="decimal" value="${escapeHtml(taxVal)}" placeholder="0"></div>
        </div>
        <div class="field-grid-2">
          <div class="field"><label for="inv_deposit">Deposit already paid ($)</label><input id="inv_deposit" name="deposit" inputmode="decimal" value="${escapeHtml(depositVal)}" placeholder="0.00"></div>
          <div class="field"><label for="inv_due_label">Due date / terms</label><input id="inv_due_label" name="due_label" maxlength="120" value="${escapeHtml(src.due_label || "Due upon completion")}" placeholder="Due upon completion, Net 15, etc."></div>
        </div>
        <div class="field"><label for="inv_notes">Notes for client (optional)</label><textarea id="inv_notes" name="notes" maxlength="1000" placeholder="Thank you for your business!">${escapeHtml(src.notes || "")}</textarea></div>
      </section>
      <section class="card">
        <h2 class="card-title">Payment options (0% invoice cut)</h2>
        <p class="page-lead">Your saved payment methods from <a href="/settings#payments">Settings</a> are automatically included. You can also customize instructions or add any direct payment link for this invoice.</p>
        <div class="field"><label for="inv_payment_instructions">Payment instructions</label><textarea id="inv_payment_instructions" name="payment_instructions" maxlength="500">${escapeHtml(src.payment_instructions ?? user.payment_instructions ?? "")}</textarea></div>
        <div class="field-grid-2">
          <div class="field"><label for="inv_payment_link_label">Extra payment button label (optional)</label><input id="inv_payment_link_label" name="payment_link_label" maxlength="80" value="${escapeHtml(src.payment_link_label ?? customLinkItem?.label ?? "")}" placeholder="e.g. Pay via Square, Pay online"></div>
          <div class="field"><label for="inv_payment_link">Extra payment link URL (optional)</label><input id="inv_payment_link" name="payment_link" type="url" maxlength="500" value="${escapeHtml(src.payment_link ?? customLinkItem?.url ?? "")}" placeholder="https://... (any payment link)"></div>
        </div>
        <div class="field">
          <label for="inv_status">Status</label>
          <select id="inv_status" name="status">
            <option value="unpaid"${(src.status || "unpaid") === "unpaid" ? " selected" : ""}>Unpaid</option>
            <option value="paid"${src.status === "paid" ? " selected" : ""}>Paid</option>
          </select>
        </div>
      </section>
      <div class="bottom-total-bar">
        <div class="bottom-total-top"><span>Invoice total</span><strong id="live-total-display" class="num">${formatCents(invoice?.total_cents || 0)}</strong></div>
      </div>
      <div class="btn-stack" style="margin-top:16px;">
        <button type="submit" class="btn btn-primary btn-full">${isEdit ? "Save invoice changes" : "Create invoice"}</button>
        <a href="${isEdit ? `/invoices/${invoice.id}` : "/?filter=invoices"}" class="btn btn-secondary btn-full">Cancel</a>
      </div>
    </form>`;
  return layout({ title: isEdit ? `Edit invoice #${invoiceDisplayNumber(invoice)}` : "New invoice", user, activeNav: "invoices", body, narrow: true });
}
