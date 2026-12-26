import { formatValidUntil } from "../views/html.js";

export const MESSAGE_TOGGLE_KEYS = [
  "include_price",
  "include_job_site",
  "include_number",
  "include_date",
  "include_business_phone",
  "include_notes",
  "include_link",
];

export const MESSAGE_PLACEHOLDERS = [
  { token: "{{customer_name}}", label: "Customer" },
  { token: "{{business_name}}", label: "Business" },
  { token: "{{job_title}}", label: "Job title" },
  { token: "{{quote_link}}", label: "Link" },
  { token: "{{total}}", label: "Price" },
  { token: "{{job_site}}", label: "Job site" },
  { token: "{{number}}", label: "Number" },
  { token: "{{valid_until}}", label: "Valid until" },
  { token: "{{due_date}}", label: "Due date" },
  { token: "{{business_phone}}", label: "Business phone" },
];

export const DEFAULT_CHANNEL_TOGGLES = Object.freeze({
  include_price: true,
  include_job_site: true,
  include_number: true,
  include_date: false,
  include_business_phone: false,
  include_notes: false,
  include_link: true,
});

export const DEFAULT_MESSAGE_SETTINGS = Object.freeze({
  sms: Object.freeze({
    template: "",
    ...DEFAULT_CHANNEL_TOGGLES,
  }),
  email: Object.freeze({
    subject_template: "",
    template: "",
    ...DEFAULT_CHANNEL_TOGGLES,
  }),
});

function toBool(value, fallback) {
  if (typeof value === "boolean") return value;
  if (value === 1 || value === "1" || value === "true" || value === "on" || value === "yes") return true;
  if (value === 0 || value === "0" || value === "false" || value === "off" || value === "no" || value === "") return false;
  return fallback;
}

function cleanTemplate(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").trim().slice(0, maxLen);
}

function normalizeChannelConfig(raw, defaults, includeSubject = false) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {
    template: cleanTemplate(src.template ?? "", 1500),
  };
  if (includeSubject) {
    out.subject_template = cleanTemplate(src.subject_template ?? "", 200);
  }
  for (const key of MESSAGE_TOGGLE_KEYS) {
    out[key] = Object.prototype.hasOwnProperty.call(src, key) ? toBool(src[key], defaults[key]) : defaults[key];
  }
  return out;
}

export function parseMessageSettings(value) {
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw || "{}");
    } catch {
      raw = {};
    }
  }
  const obj = raw && typeof raw === "object" ? raw : {};
  return {
    sms: normalizeChannelConfig(obj.sms, DEFAULT_MESSAGE_SETTINGS.sms, false),
    email: normalizeChannelConfig(obj.email, DEFAULT_MESSAGE_SETTINGS.email, true),
  };
}

export function messageSettingsFromForm(body, currentSettings = null) {
  const base = parseMessageSettings(currentSettings);
  const src = body && typeof body === "object" ? body : {};
  const reset = typeof src.reset === "string" ? src.reset.trim().toLowerCase() : "";

  if (reset === "all") {
    return parseMessageSettings(DEFAULT_MESSAGE_SETTINGS);
  }
  if (reset === "sms") {
    return {
      sms: parseMessageSettings(DEFAULT_MESSAGE_SETTINGS).sms,
      email: base.email,
    };
  }
  if (reset === "email") {
    return {
      sms: base.sms,
      email: parseMessageSettings(DEFAULT_MESSAGE_SETTINGS).email,
    };
  }

  // Support nested JSON API shape ({ sms: {...}, email: {...} })
  if ((src.sms && typeof src.sms === "object") || (src.email && typeof src.email === "object")) {
    return {
      sms: src.sms ? normalizeChannelConfig({ ...base.sms, ...src.sms }, DEFAULT_MESSAGE_SETTINGS.sms, false) : base.sms,
      email: src.email
        ? normalizeChannelConfig({ ...base.email, ...src.email }, DEFAULT_MESSAGE_SETTINGS.email, true)
        : base.email,
    };
  }

  // HTML form shape (sms_template, sms_include_price, email_subject_template, email_template, email_include_price, ...)
  const readCheckbox = (key, fallback) => {
    if (!Object.prototype.hasOwnProperty.call(src, key)) return false;
    const val = src[key];
    if (Array.isArray(val)) return val.some((item) => toBool(item, false));
    return toBool(val, fallback);
  };

  const hasSmsFields =
    Object.prototype.hasOwnProperty.call(src, "sms_template") ||
    Object.prototype.hasOwnProperty.call(src, "sms_form_present");
  const hasEmailFields =
    Object.prototype.hasOwnProperty.call(src, "email_template") ||
    Object.prototype.hasOwnProperty.call(src, "email_subject_template") ||
    Object.prototype.hasOwnProperty.call(src, "email_form_present");

  const nextSms = hasSmsFields
    ? normalizeChannelConfig(
        {
          template: src.sms_template ?? "",
          ...Object.fromEntries(MESSAGE_TOGGLE_KEYS.map((k) => [k, readCheckbox(`sms_${k}`, DEFAULT_CHANNEL_TOGGLES[k])])),
        },
        DEFAULT_MESSAGE_SETTINGS.sms,
        false,
      )
    : base.sms;

  const nextEmail = hasEmailFields
    ? normalizeChannelConfig(
        {
          subject_template: src.email_subject_template ?? "",
          template: src.email_template ?? "",
          ...Object.fromEntries(MESSAGE_TOGGLE_KEYS.map((k) => [k, readCheckbox(`email_${k}`, DEFAULT_CHANNEL_TOGGLES[k])])),
        },
        DEFAULT_MESSAGE_SETTINGS.email,
        true,
      )
    : base.email;

  return { sms: nextSms, email: nextEmail };
}

function buildContext({
  docType = "estimate",
  customerName = "",
  businessName = "",
  businessPhone = "",
  docNumber = "",
  jobTitle = "",
  jobSite = "",
  totalLabel = "",
  validUntil = "",
  dueDate = "",
  notes = "",
  shareUrl = "",
}) {
  const isInvoice = docType === "invoice";
  const numberLabel = docNumber !== "" && docNumber != null ? `#${docNumber}` : "";
  const formattedValid = validUntil ? formatValidUntil(validUntil) : "";
  const formattedDue = dueDate ? String(dueDate).trim() : "";
  return {
    isInvoice,
    docType: isInvoice ? "invoice" : "estimate",
    customerName: String(customerName || "").trim(),
    businessName: String(businessName || "").trim(),
    businessPhone: String(businessPhone || "").trim(),
    docNumber: docNumber !== "" && docNumber != null ? String(docNumber) : "",
    numberLabel,
    jobTitle: String(jobTitle || "").trim(),
    jobSite: String(jobSite || "").trim(),
    totalLabel: String(totalLabel || "").trim(),
    validUntil: formattedValid,
    dueDate: formattedDue,
    notes: String(notes || "").trim(),
    shareUrl: String(shareUrl || "").trim(),
  };
}

function applyTemplate(template, ctx, cfg) {
  const dateValue = ctx.isInvoice ? ctx.dueDate || ctx.validUntil : ctx.validUntil || ctx.dueDate;
  const notesValue = ctx.notes || ctx.jobTitle;
  const map = {
    customer_name: ctx.customerName,
    business_name: ctx.businessName,
    job_title: ctx.jobTitle,
    quote_link: cfg.include_link ? ctx.shareUrl : "",
    invoice_link: cfg.include_link ? ctx.shareUrl : "",
    link: cfg.include_link ? ctx.shareUrl : "",
    total: cfg.include_price ? ctx.totalLabel : "",
    price: cfg.include_price ? ctx.totalLabel : "",
    job_site: cfg.include_job_site ? ctx.jobSite : "",
    address: cfg.include_job_site ? ctx.jobSite : "",
    number: cfg.include_number ? ctx.numberLabel : "",
    valid_until: cfg.include_date ? ctx.validUntil : "",
    due_date: cfg.include_date ? dateValue : "",
    business_phone: cfg.include_business_phone ? ctx.businessPhone : "",
    notes: cfg.include_notes ? notesValue : "",
    doc_type: ctx.docType,
  };

  const replaced = String(template).replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const normalized = String(key).toLowerCase();
    return Object.prototype.hasOwnProperty.call(map, normalized) ? map[normalized] : "";
  });

  // Clean up lines that became whitespace-only or excessive blank lines
  return replaced
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function renderDefaultBody(ctx, cfg) {
  const hi = ctx.customerName ? `Hi ${ctx.customerName}` : "Hi";
  const docLabel = ctx.isInvoice ? "invoice" : "estimate";
  const intro =
    cfg.include_number && ctx.numberLabel
      ? `${hi}, here is ${docLabel} ${ctx.numberLabel} from ${ctx.businessName}.`
      : `${hi}, here is your ${docLabel} from ${ctx.businessName}.`;

  const lines = [intro];
  if (cfg.include_notes && (ctx.jobTitle || ctx.notes)) {
    if (ctx.jobTitle) lines.push(`Job: ${ctx.jobTitle}`);
    if (ctx.notes && ctx.notes !== ctx.jobTitle) lines.push(`Notes: ${ctx.notes}`);
  }
  if (cfg.include_job_site && ctx.jobSite) {
    lines.push(`Job site: ${ctx.jobSite}`);
  }
  if (cfg.include_price && ctx.totalLabel) {
    lines.push(`${ctx.isInvoice ? "Amount due" : "Total"}: ${ctx.totalLabel}`);
  }
  if (cfg.include_date) {
    if (ctx.isInvoice && ctx.dueDate) {
      lines.push(`Due: ${ctx.dueDate}`);
    } else if (!ctx.isInvoice && ctx.validUntil) {
      lines.push(`Valid until: ${ctx.validUntil}`);
    }
  }
  if (cfg.include_business_phone && ctx.businessPhone) {
    lines.push(`Questions? Call or text ${ctx.businessPhone}`);
  }
  if (cfg.include_link && ctx.shareUrl) {
    lines.push(ctx.isInvoice ? `View your invoice here: ${ctx.shareUrl}` : `Review and approve it here: ${ctx.shareUrl}`);
  }
  return lines.join("\n");
}

function renderDefaultSubject(ctx, cfg) {
  const title = ctx.isInvoice ? "Invoice" : "Estimate";
  if (cfg.include_number && ctx.numberLabel) {
    return `${title} ${ctx.numberLabel} from ${ctx.businessName}`;
  }
  return `${title} from ${ctx.businessName}`;
}

export function renderCustomerMessage({ channel = "sms", settings = null, ...doc }) {
  const parsed = parseMessageSettings(settings);
  const cfg = channel === "email" ? parsed.email : parsed.sms;
  const ctx = buildContext(doc);

  const body = cfg.template ? applyTemplate(cfg.template, ctx, cfg) : renderDefaultBody(ctx, cfg);

  if (channel === "email") {
    const subject = cfg.subject_template
      ? applyTemplate(cfg.subject_template, ctx, cfg)
      : renderDefaultSubject(ctx, cfg);
    return { subject, body };
  }

  return { body };
}

export function phoneDigitsForSms(contact) {
  const digits = String(contact || "").replace(/[^\d+]/g, "");
  return digits.replace(/\+/g, "").length >= 7 ? digits : "";
}

export function buildImessageHref(contact, bodyText) {
  const phone = phoneDigitsForSms(contact);
  return `sms:${encodeURIComponent(phone)}&body=${encodeURIComponent(bodyText)}`;
}

export function buildAndroidSmsHref(contact, bodyText) {
  const phone = phoneDigitsForSms(contact);
  return `sms:${encodeURIComponent(phone)}?body=${encodeURIComponent(bodyText)}`;
}

export function buildWhatsAppHref(contact, bodyText) {
  const rawDigits = String(contact || "").replace(/\D/g, "");
  const encoded = encodeURIComponent(bodyText);
  if (rawDigits.length === 10) {
    return `https://wa.me/1${rawDigits}?text=${encoded}`;
  }
  if (rawDigits.length >= 11) {
    return `https://wa.me/${rawDigits}?text=${encoded}`;
  }
  return `https://api.whatsapp.com/send?text=${encoded}`;
}

export function buildMessengerHref() {
  return "https://www.messenger.com/new";
}

export function buildSafeMailtoHref(email, subject, bodyText) {
  const to = String(email || "").trim();
  const safeTo = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(to)
    ? encodeURIComponent(to).replace(/%40/g, "@")
    : "";
  return `mailto:${safeTo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
}

export function buildSendPayloads({
  user,
  docType = "estimate",
  doc,
  totalLabel,
  shareUrl,
}) {
  const settings = parseMessageSettings(user?.message_settings);
  const shared = {
    docType,
    customerName: doc.customer_name || "",
    businessName: user?.business_name || "",
    businessPhone: user?.business_phone || "",
    docNumber: doc.doc_number,
    jobTitle: doc.job_title || "",
    jobSite: doc.job_site || "",
    totalLabel,
    validUntil: doc.valid_until || "",
    dueDate: doc.due_label || "",
    notes: doc.not_included || "",
    shareUrl,
  };

  const sms = renderCustomerMessage({ channel: "sms", settings, ...shared });
  const email = renderCustomerMessage({ channel: "email", settings, ...shared });
  const phone = String(doc.customer_contact || "");
  const customerEmail = String(doc.customer_email || "");

  return {
    smsMessage: sms.body,
    emailSubject: email.subject,
    emailBody: email.body,
    imessageHref: buildImessageHref(phone, sms.body),
    androidSmsHref: buildAndroidSmsHref(phone, sms.body),
    whatsappHref: buildWhatsAppHref(phone, sms.body),
    messengerHref: buildMessengerHref(),
    mailtoHref: buildSafeMailtoHref(customerEmail, email.subject, email.body),
  };
}
