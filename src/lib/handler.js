import { invoiceDisplayNumber } from "../views/html.js";
import { renderSetupWizardPage } from "../views/setupWizard.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalBaseUrl, loginDelayMs, shareBaseUrl, isDevResetVisible } from "./config.js";
import { INDEXNOW_KEY_PATH, INDEXNOW_KEY } from "./indexnow.js";
import { QUOTE_TEMPLATE_SLUGS } from "../views/marketing/quoteTemplates.js";
import { renderFreeQuoteGeneratorPage } from "../views/marketing/quoteGenerator.js";
import { renderCalculatorsHubPage, renderCalculatorPage, CALCULATOR_SLUGS } from "../views/marketing/calculators.js";
import {
  applyStripeEvent,
  billingConfigured,
  constructWebhookEvent,
  createCheckoutSession,
  createPortalSession,
  webhookConfigured,
} from "./billing.js";
import { formatCentsPlain } from "./money.js";
import { getEffectivePaymentItems, paymentMethodsFromUser } from "./payments.js";
import { csvCell, safeEqualStrings } from "./security.js";
import { checkRateLimit } from "./ratelimit.js";
import { validateLogoBytes, decodeLogoDataUrl, extractMultipartFile } from "./logo.js";
import { ingestBeacon, trackServerEvent } from "./analytics.js";
import { ensureReferralCode, generatorDraftCookie, normalizeReferralCode, readCookie, referralCodeFromRequest, referralCookie, referralUrl } from "./referrals.js";
import {
  checkOwnerLoginLock,
  clearOwnerLoginFailures,
  createOwnerSessionToken,
  isOwnerAuthenticated,
  isOwnerConfigured,
  ownerHeaders,
  ownerSessionCookie,
  recordOwnerLoginFailure,
  verifyOwnerPasscode,
} from "./ownerAuth.js";
import { buildOwnerCsv, getOwnerOverview, normalizeRange } from "./ownerData.js";
import { internalStepFromParams, isInternalHost, isInternalUtm, mergeInternalSteps } from "./accountFilter.js";
import { renderOwnerDashboardPage, renderOwnerLoginPage } from "../views/owner.js";
import {
  applyHeaders,
  assertSafeWrite,
  clientIp,
  clientKey,
  emailDelayKey,
  extractFormItems,
  html,
  json,
  readBody,
  readRawBody,
  readSessionToken,
  redirect,
  sessionCookie,
  sleep,
  submittedFormValues,
  maybeCompressResponse,
  wantsJson,
} from "./http.js";
import {
  authenticateUser,
  changePassword,
  clearLoginFailures,
  consumePasswordReset,
  consumeRecoveryCode,
  convertEstimateToInvoice,
  createClient,
  createEstimate,
  createPasswordReset,
  createSavedItem,
  createSession,
  consumeRecoveryFlash,
  saveUserLogo,
  clearUserLogo,
  createStandaloneInvoice,
  createDemoRequest,
  createUser,
  deleteClient,
  deleteEstimate,
  deleteInvoice,
  deleteSavedItem,
  deleteSession,
  duplicateEstimate,
  getApprovalRecordForOwner,
  getClientForOwner,
  getEstimateForOwner,
  getLoginLock,
  getInvoiceForOwner,
  getOnboardingState,
  getPlanUsage,
  getPublicApprovalRecord,
  getPublicEstimateByToken,
  getPublicInvoiceByToken,
  getSavedItemForOwner,
  getUserBySessionToken,
  listClients,
  listSavedItems,
  listUnpaidInvoices,
  listWorkspaceRecords,
  markEstimateSent,
  normalizeSendChannel,
  markInvoiceReminded,
  markInvoiceSent,
  recordLoginFailure,
  regenerateRecoveryCode,
  requestChangesByToken,
  approveEstimateByToken,
  declineEstimateByToken,
  setEstimateStatus,
  setInvoiceStatus,
  applyTradeStarterPresets,
  completeOnboardingWizard,
  setOnboardingDismissed,
  setOnboardingStep,
  updateSetupProfile,
  signupSourceCounts,
  updateClient,
  updateEstimate,
  updateInvoice,
  updateMessageSettings,
  updatePaymentSettings,
  updateSavedItem,
  updateUserSettings,
} from "./store.js";
import { normalizeWorkspaceSort } from "../views/pages.js";
import {
  renderClientEditPage,
  renderClientsPage,
  renderInvoiceBuilderPage,
  renderServicesPage,
} from "../views/uxPages.js";
import { renderHomePage as renderMarketingHomePage } from "../views/marketing/home.js";
import { renderHowItWorksPage } from "../views/marketing/howItWorks.js";
import { renderMarketingPricingPage } from "../views/marketing/pricing.js";
import { renderFeaturesHubPage, renderFeaturePage } from "../views/marketing/features.js";
import { renderIndustriesHubPage, renderIndustryPage } from "../views/marketing/industries.js";
import { renderCustomersHubPage, renderCaseStudyPage, renderSwitchPage, renderComparePage } from "../views/marketing/compare.js";
import { renderGuidesIndexPage, renderSeoPage, renderTemplatesIndexPage } from "../views/marketing/seoContent.js";
import { SEO_PAGES } from "../views/marketing/seoPagesData.js";
import { sql } from "./db.js";
import { renderAboutPage, renderQuoteTemplatesHubPage, renderQuoteTemplatePage, renderContactPage, renderSecurityPage } from "../views/marketing/company.js";
import { renderLegalPage, renderThanksPage, renderErrorPage, renderStatusPage } from "../views/marketing/tier3.js";
import {
  renderAuthPage,
  renderEstimateBuilderPage,
  renderEstimatePreviewPage,
  renderHelpPage,
  renderHomePage,
  renderInvoicePage,
  renderLandingPage,
  renderLimitPage,
  renderNotFoundPage,
  renderPricingPage,
  renderPublicEstimatePage,
  renderPublicInvoicePage,
  renderAcceptedVersionPage,
  renderSettingsPage,
  renderReferralPrompt,
  renderUnpaidInvoicesPage,
  renderTermsPage,
  renderPrivacyPage,
} from "../views/pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PUBLIC_DIR = path.join(ROOT, "public");

const STATIC_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

const STATIC_CACHE = new Map();

function serveStatic(pathname) {
  if (pathname.includes("..") || pathname.includes("\\")) return null;
  const allowed =
    pathname === "/styles.css" ||
    pathname === "/marketing.css" ||
    pathname === "/marketing.js" ||
    pathname === "/app.js" ||
    pathname === "/generator.js" ||
    pathname === "/generator.css" ||
    pathname === "/calculators.js" ||
    pathname === "/calculators.css" ||
    pathname === "/calculator-math.js" ||
    pathname === "/analytics.js" ||
    pathname === "/owner.js" ||
    pathname === "/owner.css" ||
    pathname === "/favicon.svg" ||
    pathname === "/favicon.ico" ||
    pathname === "/logo.svg" ||
    pathname === "/logo-mark.svg" ||
    pathname === "/logo-inverse.svg" ||
    pathname === "/logo-stacked.svg" ||
    pathname === "/apple-touch-icon.png" ||
    pathname === "/icon-192.png" ||
    pathname === "/icon-512.png" ||
    pathname === "/manifest.webmanifest" ||
    /^\/fonts\/[a-z0-9._-]+\.woff2$/.test(pathname) ||
    /^\/screens\/[a-z0-9._-]+\.(avif|webp|png)$/.test(pathname) ||
    /^\/og\/[a-z0-9._-]+\.(png|webp)$/.test(pathname) ||
    /^\/photos\/[a-z0-9._-]+\.(jpg|jpeg|png|svg|webp|avif)$/.test(pathname);
  if (!allowed) return null;
  const fileName = pathname === "/favicon.ico" ? "favicon.svg" : pathname.slice(1);
  const filePath = path.join(PUBLIC_DIR, fileName);
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  let cached = STATIC_CACHE.get(filePath);
  if (!cached) {
    const buf = fs.readFileSync(filePath);
    const stat = fs.statSync(filePath);
    const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    const cacheControl =
      ext === ".woff2"
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600, stale-while-revalidate=86400";
    cached = { buf, etag, cacheControl, contentType: STATIC_TYPES[ext] || "application/octet-stream" };
    if (STATIC_CACHE.size < 128) STATIC_CACHE.set(filePath, cached);
  }
  return new Response(cached.buf, {
    status: 200,
    headers: {
      "content-type": cached.contentType,
      "cache-control": cached.cacheControl,
      etag: cached.etag,
    },
  });
}

function buildCsvExport(records) {
  const header = ["Type", "Number", "Status", "Customer", "Contact", "Service", "Subtotal", "Tax", "Total", "Created", "Sent", "Approved", "Paid"];
  const lines = [header.map(csvCell).join(",")];
  for (const e of records.estimates) {
    lines.push(
      ["Estimate", `#${e.doc_number}`, e.status, e.customer_name, e.customer_contact, e.job_title, formatCentsPlain(e.subtotal_cents), formatCentsPlain(e.tax_cents), formatCentsPlain(e.total_cents), e.created_at || "", e.sent_at || "", e.approved_at || "", ""]
        .map(csvCell)
        .join(","),
    );
  }
  for (const inv of records.invoices) {
    const status = inv.status === "paid" && inv.paid_at ? "paid" : "unpaid";
    lines.push(
      ["Invoice", `#${invoiceDisplayNumber(inv)}`, status, inv.customer_name, inv.customer_contact, inv.job_title, formatCentsPlain(inv.subtotal_cents), formatCentsPlain(inv.tax_cents), formatCentsPlain(inv.total_cents), inv.created_at || "", inv.sent_at || "", "", inv.paid_at || ""]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}

function fail(request, err, user, { api = false, customer = false } = {}) {
  const status = err.statusCode || 500;
  const message = status === 500 ? "Something went wrong." : err.message;
  if (api || wantsJson(request)) return json({ error: message }, status);
  if (status === 402) return html(renderLimitPage({ user, usage: { used: 5, limit: 5 } }), 402);
  return html(renderNotFoundPage({ user, customer }), status === 404 ? 404 : status);
}

function isRead(method) {
  return method === "GET" || method === "HEAD";
}

function estimatePayloadFromBody(body) {
  return {
    client_id: body.client_id,
    customer_name: body.customer_name,
    customer_contact: body.customer_contact,
    customer_phone: body.customer_phone,
    customer_email: body.customer_email,
    job_site: body.job_site,
    job_title: body.job_title,
    not_included: body.not_included,
    notes: body.notes,
    payment_instructions: body.payment_instructions,
    valid_until: body.valid_until,
    tax_percent: body.tax_percent,
    discount: body.discount,
    deposit: body.deposit,
    esignature_enabled: body.esignature_enabled,
    items: extractFormItems(body),
  };
}

function invoicePayloadFromBody(body) {
  return {
    client_id: body.client_id,
    customer_name: body.customer_name,
    customer_contact: body.customer_contact,
    customer_phone: body.customer_phone,
    customer_email: body.customer_email,
    job_site: body.job_site,
    job_title: body.job_title,
    due_label: body.due_label,
    notes: body.notes,
    payment_instructions: body.payment_instructions,
    payment_link: body.payment_link,
    payment_link_label: body.payment_link_label,
    tax_percent: body.tax_percent,
    discount: body.discount,
    deposit: body.deposit,
    status: body.status,
    items: extractFormItems(body),
  };
}

function wantsSaveAndSend(body) {
  const intent = typeof body.intent === "string" ? body.intent.trim().toLowerCase() : "";
  return intent === "send";
}

function phoneDigits(value) {
  return String(value || "").replace(/[^\d+]/g, "");
}

function emailLooksValid(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

// Returns a message when the chosen channel is missing its recipient, else "".
function sendRecipientProblem(channel, est) {
  const needsPhone = channel === "sms" || channel === "both";
  const needsEmail = channel === "email" || channel === "both";
  const missingPhone = needsPhone && phoneDigits(est.customer_contact).length < 7;
  const missingEmail = needsEmail && !emailLooksValid(est.customer_email);
  if (missingPhone && missingEmail) return "Add the customer's phone number and email to send by text and email, or choose Save Draft.";
  if (missingPhone) return "Add the customer's phone number to send by text, or choose Save Draft.";
  if (missingEmail) {
    return est.customer_email
      ? "Enter a valid customer email to send by email, or choose Save Draft."
      : "Add the customer's email to send by email, or choose Save Draft.";
  }
  return "";
}

async function finishEstimateSave(request, { user, est, body, billingReady }) {
  if (!wantsSaveAndSend(body)) return applyHeaders(redirect(`/estimates/${est.id}`), request);
  const channel = normalizeSendChannel(body.send_via) || "sms";
  const problem = sendRecipientProblem(channel, est);
  if (problem) {
    const savedItems = await listSavedItems(user.id);
    const submitted = { ...submittedFormValues(body), send_via: channel };
    return applyHeaders(
      html(renderEstimateBuilderPage({ user, estimate: est, savedItems, error: problem, submitted }), 400),
      request,
    );
  }
  try {
    await markEstimateSent(user.id, est.id, channel);
    trackServerEvent(request, { userId: user.id, eventName: "estimate_sent", path: `/estimates/${est.id}`, label: channel, metadata: { estimateId: est.id, via: channel } });
  } catch {
    // Not ready to send yet (missing name, items, or price). The detail page explains what is missing.
  }
  return applyHeaders(redirect(`/estimates/${est.id}?send=${channel}`), request);
}

function workspaceNotice(url) {
  const deleted = url.searchParams.get("deleted") || "";
  if (/^\d{1,12}$/.test(deleted)) return `Estimate #${deleted} deleted.`;
  return "";
}

function isOwnerPath(pathname) {
  return (
    pathname === "/" ||
    pathname === "/unpaid" ||
    pathname === "/logout" ||
    pathname === "/setup" ||
    pathname.startsWith("/setup/") ||
    pathname === "/clients" ||
    pathname.startsWith("/clients/") ||
    pathname === "/services" ||
    pathname.startsWith("/services/") ||
    pathname.startsWith("/onboarding/") ||
    pathname.startsWith("/estimates") ||
    pathname.startsWith("/invoices") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/billing") ||
    pathname.startsWith("/api/")
  );
}

function robotsTxt() {
  return `User-agent: *
Allow: /
Allow: /how-it-works
Allow: /features
Allow: /industries
Allow: /pricing
Allow: /customers
Allow: /switch
Allow: /guides
Allow: /templates
Allow: /compare
Allow: /about
Allow: /quote-templates
Allow: /calculators
Allow: /calculators/pressure-washing
Allow: /calculators/house-cleaning
Allow: /calculators/lawn-care
Allow: /calculators/painting
Allow: /calculators/handyman
Allow: /calculators/window-cleaning
Allow: /contact
Allow: /security
Allow: /status
Allow: /legal
Disallow: /e/
Disallow: /q/
Disallow: /i/
Disallow: /thanks/
Disallow: /settings
Disallow: /estimates
Disallow: /invoices
Disallow: /unpaid
Disallow: /billing
Disallow: /api/
Disallow: /forgot
Disallow: /reset
Sitemap: ${canonicalBaseUrl()}/sitemap.xml
`;
}

function sitemapXml() {
  const base = canonicalBaseUrl();
  const pages = [
    "/",
    "/how-it-works",
    "/pricing",
    "/features",
    "/features/quotes",
    "/features/invoicing",
    "/features/payments",
    "/features/follow-up",
    "/industries",
    "/industries/plumbing",
    "/industries/electrical",
    "/industries/hvac",
    "/industries/landscaping",
    "/industries/cleaning",
    "/industries/roofing",
    "/industries/painting",
    "/industries/pressure-washing",
    "/industries/handyman",
    "/industries/tree-service",
    "/industries/fencing",
    "/industries/concrete",
    "/industries/remodeling",
    "/industries/window-gutter",
    "/industries/junk-removal",
    "/industries/pool-service",
    "/industries/pest-control",
    "/industries/flooring",
    "/customers",
    "/customers/plumbing-owner",
    "/customers/exterior-crew",
    "/switch",
    "/compare/jobber",
    "/compare/joist",
    "/guides",
    "/templates",
    ...SEO_PAGES.map((p) => p.path),
    "/about",
    "/quote-templates",
    "/quote-templates/plumbing",
    "/quote-templates/electrical",
    "/quote-templates/hvac",
    "/quote-templates/landscaping",
    "/quote-templates/pressure-washing",
    "/quote-templates/painting",
    "/quote-templates/roofing",
    "/quote-templates/handyman",
    "/quote-templates/cleaning",
    "/quote-templates/tree-service",
    "/calculators",
    "/calculators/pressure-washing",
    "/calculators/house-cleaning",
    "/calculators/lawn-care",
    "/calculators/painting",
    "/calculators/handyman",
    "/calculators/window-cleaning",
    "/free-quote-generator",
    "/free-quote-generator/plumbing",
    "/free-quote-generator/electrical",
    "/free-quote-generator/hvac",
    "/free-quote-generator/landscaping",
    "/free-quote-generator/pressure-washing",
    "/free-quote-generator/painting",
    "/free-quote-generator/roofing",
    "/free-quote-generator/handyman",
    "/free-quote-generator/cleaning",
    "/free-quote-generator/tree-service",
    "/contact",
    "/security",
    "/status",
    "/legal/terms",
    "/legal/privacy",
    "/legal/dpa",
    "/legal/cookies",
  ];
  const urls = pages
    .map((p) => `  <url><loc>${base}${p === "/" ? "/" : p}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function signupSourceFrom(request, url, body = {}) {
  const referer = request.headers.get("referer") || "";
  let referrerHost = String(body.referrer_host || "").trim();
  if (referrerHost && isInternalHost(referrerHost)) referrerHost = "";
  let refererPath = "";
  if (referer) {
    try {
      const refUrl = new URL(referer);
      if (!referrerHost && !isInternalHost(refUrl.hostname)) {
        referrerHost = refUrl.hostname.toLowerCase().replace(/^www\./, "");
      }
      if (isInternalHost(refUrl.hostname)) {
        refererPath = refUrl.pathname || "";
      }
    } catch {
      // ignore invalid referer
    }
  }

  const bodySrc = String(body.utm_source || "").trim();
  const bodyMed = String(body.utm_medium || "").trim();
  const bodyCamp = String(body.utm_campaign || "").trim();
  const urlSrc = String(url.searchParams.get("utm_source") || "").trim();
  const urlMed = String(url.searchParams.get("utm_medium") || "").trim();
  const urlCamp = String(url.searchParams.get("utm_campaign") || "").trim();
  const urlFrom = String(url.searchParams.get("from") || body.from || "").trim();

  const bodyIsInternal = isInternalUtm(bodySrc, bodyMed);
  const urlIsInternal = isInternalUtm(urlSrc, urlMed);

  let utm_source = "";
  let utm_medium = "";
  let utm_campaign = "";
  if (bodySrc && !bodyIsInternal) {
    utm_source = bodySrc;
    utm_medium = bodyMed;
    utm_campaign = bodyCamp;
  } else if (urlSrc && !urlIsInternal) {
    utm_source = urlSrc;
    utm_medium = urlMed;
    utm_campaign = urlCamp;
  }

  let existingSteps = [];
  if (typeof body.internal_steps === "string" && body.internal_steps.trim()) {
    try {
      const parsed = JSON.parse(body.internal_steps);
      if (Array.isArray(parsed)) existingSteps = parsed;
    } catch {
      existingSteps = body.internal_steps.split(",").map((s) => s.trim()).filter(Boolean);
    }
  } else if (Array.isArray(body.internal_steps)) {
    existingSteps = body.internal_steps;
  }

  let internalSteps = mergeInternalSteps(existingSteps, body.internal_source || "");
  if (bodyIsInternal) {
    internalSteps = mergeInternalSteps(
      internalSteps,
      internalStepFromParams({ utmSource: bodySrc, utmMedium: bodyMed, utmCampaign: bodyCamp, from: urlFrom }),
    );
  }
  if (urlIsInternal || urlFrom) {
    internalSteps = mergeInternalSteps(
      internalSteps,
      internalStepFromParams({ utmSource: urlSrc, utmMedium: urlMed, utmCampaign: urlCamp, from: urlFrom }),
    );
  }
  const landingPath = String(body.landing_path || refererPath || "").trim().split("?")[0].split("#")[0];
  if (landingPath) {
    internalSteps = mergeInternalSteps(internalSteps, internalStepFromParams({ path: landingPath }));
  }
  const internalSource =
    String(body.internal_source || "").trim() ||
    (internalSteps.length ? internalSteps[internalSteps.length - 1] : "");

  const ref = referralCodeFromRequest(request, url, body);

  return {
    ref,
    utm_source,
    utm_medium,
    utm_campaign,
    referrer_host: referrerHost,
    landing_path: landingPath.startsWith("/") ? landingPath : "",
    internal_source: internalSource,
    internal_steps: internalSteps,
  };
}

function customerHtml(body, status = 200) {
  return html(body, status, { "x-robots-tag": "noindex, nofollow" });
}

function safeNextPath(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.length > 200) return "";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\r\n]/.test(raw)) return "";
  return raw;
}

export async function handleRequest(request, { compress = true } = {}) {
  let response = await dispatchRequest(request);
  response = attachReferralCookie(request, response);
  if (!compress) return response;
  return maybeCompressResponse(response, request);
}

function attachReferralCookie(request, response) {
  try {
    if ((request.method || "GET") !== "GET") return response;
    const url = new URL(request.url);
    const ref = normalizeReferralCode(url.searchParams.get("ref"));
    if (!ref) return response;
    if (normalizeReferralCode(readCookie(request, "kq_ref"))) return response;
    const cookie = referralCookie(ref, request);
    if (!cookie) return response;
    const headers = new Headers(response.headers);
    headers.append("set-cookie", cookie);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch {
    return response;
  }
}

async function dispatchRequest(request) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  const rawMethod = request.method || "GET";
  const method = rawMethod === "HEAD" ? "GET" : rawMethod;

  try {
    const staticFile = isRead(rawMethod) ? serveStatic(pathname) : null;
    if (staticFile) return applyHeaders(staticFile, request);

    if (method === "GET" && pathname === "/health") {
      return applyHeaders(json({ ok: true }), request);
    }
    if (method === "GET" && pathname === "/robots.txt") {
      return applyHeaders(new Response(robotsTxt(), { headers: { "content-type": "text/plain; charset=utf-8" } }), request);
    }
    if (method === "GET" && pathname === "/sitemap.xml") {
      return applyHeaders(new Response(sitemapXml(), { headers: { "content-type": "application/xml; charset=utf-8" } }), request);
    }
    if (method === "GET" && pathname === INDEXNOW_KEY_PATH) {
      return applyHeaders(new Response(INDEXNOW_KEY, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } }), request);
    }

    if (pathname === "/api/stripe/webhook" && rawMethod === "POST") {
      if (!webhookConfigured()) return applyHeaders(json({ error: "Webhook is not connected." }, 503), request);
      const raw = await readRawBody(request);
      try {
        const event = constructWebhookEvent(raw, request.headers.get("stripe-signature") || "");
        const applied = await applyStripeEvent(event);
        if (!applied.ok) return applyHeaders(json({ error: "Webhook could not be applied." }, 500), request);
        return applyHeaders(json({ received: true }), request);
      } catch (err) {
        if (err?.statusCode === 500) return applyHeaders(json({ error: "Webhook could not be applied." }, 500), request);
        return applyHeaders(json({ error: "Invalid webhook signature." }, 400), request);
      }
    }

    const sessionToken = readSessionToken(request);
    const user = sessionToken ? await getUserBySessionToken(sessionToken) : null;
    const baseUrl = shareBaseUrl();
    const billingReady = billingConfigured();

    if (method !== "GET" && method !== "HEAD") assertSafeWrite(request);

    // First-party analytics beacon (public, non-blocking, bot-filtered)
    if (pathname === "/api/t" && rawMethod === "POST") {
      const ip = clientIp(request) || "anon";
      const rl = checkRateLimit(`telemetry:${ip}`, { max: 300, windowMs: 60_000 });
      if (!rl.allowed) {
        return applyHeaders(new Response(null, { status: 204, headers: { "cache-control": "no-store" } }), request);
      }
      try {
        const raw = (await readRawBody(request)).toString("utf8");
        const payload = raw ? JSON.parse(raw) : null;
        await ingestBeacon(request, payload, user);
      } catch {
        // Never fail on malformed beacon
      }
      return applyHeaders(new Response(null, { status: 204, headers: { "cache-control": "no-store" } }), request);
    }

    // Owner-only private analytics dashboard & API
    if (pathname === "/owner" || pathname.startsWith("/owner/") || pathname.startsWith("/api/owner/")) {
      if (!isOwnerConfigured()) {
        if (pathname.startsWith("/api/owner/")) {
          return applyHeaders(json({ error: "Owner dashboard is not configured." }, 503, ownerHeaders()), request);
        }
        return applyHeaders(
          html(renderOwnerLoginPage({ error: "Owner dashboard key is not configured on this server.", locked: true }), 503, ownerHeaders()),
          request,
        );
      }

      if (pathname === "/owner/login") {
        if (method === "GET") {
          if (isOwnerAuthenticated(request)) {
            return applyHeaders(redirect("/owner", ownerHeaders()), request);
          }
          return applyHeaders(html(renderOwnerLoginPage(), 200, ownerHeaders()), request);
        }
        if (method === "POST") {
          const ip = clientIp(request) || "anon";
          const lock = checkOwnerLoginLock(ip);
          if (lock.blocked) {
            const msg = `Too many failed attempts. Wait ${Math.ceil(lock.retryAfterSeconds / 60)} minute(s) and try again.`;
            const hdrs = ownerHeaders({ "retry-after": String(lock.retryAfterSeconds) });
            if (wantsJson(request)) return applyHeaders(json({ error: msg }, 429, hdrs), request);
            return applyHeaders(html(renderOwnerLoginPage({ error: msg, locked: true }), 429, hdrs), request);
          }
          const body = await readBody(request);
          const candidate = typeof body.passcode === "string" ? body.passcode : "";
          if (!verifyOwnerPasscode(candidate)) {
            const fail = recordOwnerLoginFailure(ip);
            const msg = fail.blocked
              ? "Too many failed attempts. Locked for 15 minutes."
              : "Invalid owner passcode.";
            const status = fail.blocked ? 429 : 401;
            const hdrs = ownerHeaders(fail.blocked ? { "retry-after": String(fail.retryAfterSeconds) } : {});
            if (wantsJson(request)) return applyHeaders(json({ error: msg }, status, hdrs), request);
            return applyHeaders(html(renderOwnerLoginPage({ error: msg, locked: fail.blocked }), status, hdrs), request);
          }
          clearOwnerLoginFailures(ip);
          const token = createOwnerSessionToken();
          const hdrs = ownerHeaders({ "set-cookie": ownerSessionCookie(token, request) });
          if (wantsJson(request)) return applyHeaders(json({ ok: true }, 200, hdrs), request);
          return applyHeaders(redirect("/owner", hdrs), request);
        }
      }

      if (pathname === "/owner/logout" && method === "POST") {
        const hdrs = ownerHeaders({ "set-cookie": ownerSessionCookie("", request, 0) });
        return applyHeaders(redirect("/owner/login", hdrs), request);
      }

      if (pathname.startsWith("/api/owner/")) {
        if (!isOwnerAuthenticated(request)) {
          return applyHeaders(json({ error: "Unauthorized" }, 401, ownerHeaders()), request);
        }
        if (pathname === "/api/owner/overview" && method === "GET") {
          const data = await getOwnerOverview(url.searchParams.get("range"));
          return applyHeaders(json(data, 200, ownerHeaders()), request);
        }
        if (pathname === "/api/owner/export.csv" && method === "GET") {
          const range = normalizeRange(url.searchParams.get("range"));
          const data = await getOwnerOverview(range);
          const csv = buildOwnerCsv(data);
          return applyHeaders(
            new Response(csv, {
              status: 200,
              headers: ownerHeaders({
                "content-type": "text/csv; charset=utf-8",
                "content-disposition": `attachment; filename="kovaquote-owner-analytics-${range}.csv"`,
              }),
            }),
            request,
          );
        }
        return applyHeaders(json({ error: "Not found." }, 404, ownerHeaders()), request);
      }

      if (pathname === "/owner" && method === "GET") {
        if (!isOwnerAuthenticated(request)) {
          return applyHeaders(redirect("/owner/login", ownerHeaders()), request);
        }
        return applyHeaders(html(renderOwnerDashboardPage(), 200, ownerHeaders()), request);
      }

      return applyHeaders(redirect("/owner/login", ownerHeaders()), request);
    }

    const pubEstMatch = pathname.match(/^\/[eq]\/([A-Za-z0-9_-]{16,64})(?:\/(approve|request-changes|decline|accepted)(?:\/(\d+))?)?$/);
    if (pubEstMatch) {
      const [, token, action, recordId] = pubEstMatch;
      if (method === "GET" && !action) {
        const ip = clientIp(request) || "anon";
        const rl = checkRateLimit(`pub-read:${ip}`, { max: 120, windowMs: 60_000 });
        if (!rl.allowed) {
          return applyHeaders(customerHtml(renderErrorPage(429), 429), request);
        }
        const doc = await getPublicEstimateByToken(token);
        if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
        trackServerEvent(request, { userId: doc.owner_id, eventName: "estimate_public_viewed", path: "/e/:token", label: `#${doc.doc_number}`, metadata: { estimateId: doc.id } });
        return applyHeaders(customerHtml(renderPublicEstimatePage({ doc })), request);
      }
      if (method === "GET" && action === "accepted") {
        const found = await getPublicApprovalRecord(token, recordId || null);
        if (!found) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
        return applyHeaders(
          customerHtml(renderAcceptedVersionPage({ estimate: null, record: found.record, records: found.records, customerDoc: found.doc })),
          request,
        );
      }
      if (method === "POST" && (action === "approve" || action === "request-changes" || action === "decline")) {
        const ip = clientIp(request) || "anon";
        const rl = checkRateLimit(`pub:${ip}:${token}`, { max: 20, windowMs: 10 * 60_000 });
        if (!rl.allowed) {
          const msg = "Too many requests. Please wait a few minutes and try again.";
          const rlHeaders = { "retry-after": String(rl.retryAfterSeconds) };
          if (wantsJson(request)) return applyHeaders(json({ error: msg }, 429, rlHeaders), request);
          const doc = await getPublicEstimateByToken(token);
          if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
          return applyHeaders(html(renderPublicEstimatePage({ doc, error: msg }), 429, { "x-robots-tag": "noindex, nofollow", ...rlHeaders }), request);
        }
      }
      if (method === "POST" && action === "approve") {
        const body = await readBody(request);
        try {
          const doc = await approveEstimateByToken(token, body.approver_name || "", body.content_version || "", {
            signatureTyped: body.signature_typed,
            signatureDrawn: body.signature_drawn,
            esignAcknowledged: body.esign_acknowledged,
            signerIp: clientIp(request),
            signerUserAgent: request.headers.get("user-agent") || "",
          });
          if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
          trackServerEvent(request, { userId: doc.owner_id, eventName: "estimate_approved", path: "/e/:token/approve", label: `#${doc.doc_number}`, metadata: { estimateId: doc.id, totalCents: doc.total_cents } });
          if (wantsJson(request)) return applyHeaders(json({ estimate: doc }), request);
          return applyHeaders(customerHtml(renderPublicEstimatePage({ doc, message: "Estimate approved. Thank you!" })), request);
        } catch (err) {
          const doc = await getPublicEstimateByToken(token);
          if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
          if (wantsJson(request)) return applyHeaders(json({ error: err.message }, err.statusCode || 400), request);
          return applyHeaders(customerHtml(renderPublicEstimatePage({ doc, error: err.message }), err.statusCode || 400), request);
        }
      }
      if (method === "POST" && action === "request-changes") {
        const body = await readBody(request);
        try {
          const doc = await requestChangesByToken(token, body.note || "");
          if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
          if (wantsJson(request)) return applyHeaders(json({ estimate: doc }), request);
          return applyHeaders(customerHtml(renderPublicEstimatePage({ doc, message: "Your change request has been saved." })), request);
        } catch (err) {
          const doc = await getPublicEstimateByToken(token);
          if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
          if (wantsJson(request)) return applyHeaders(json({ error: err.message }, 400), request);
          return applyHeaders(customerHtml(renderPublicEstimatePage({ doc, error: err.message }), 400), request);
        }
      }
      if (method === "POST" && action === "decline") {
        const body = await readBody(request);
        try {
          const doc = await declineEstimateByToken(token, body.note || "");
          if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
          trackServerEvent(request, { userId: doc.owner_id, eventName: "estimate_declined", path: "/e/:token/decline", label: `#${doc.doc_number}`, metadata: { estimateId: doc.id } });
          if (wantsJson(request)) return applyHeaders(json({ estimate: doc }), request);
          return applyHeaders(customerHtml(renderPublicEstimatePage({ doc, message: "This estimate was declined." })), request);
        } catch (err) {
          const doc = await getPublicEstimateByToken(token);
          if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
          if (wantsJson(request)) return applyHeaders(json({ error: err.message }, err.statusCode || 400), request);
          return applyHeaders(customerHtml(renderPublicEstimatePage({ doc, error: err.message }), err.statusCode || 400), request);
        }
      }
    }

    const pubInvMatch = pathname.match(/^\/i\/([A-Za-z0-9_-]{16,64})$/);
    if (pubInvMatch && method === "GET") {
      const ip = clientIp(request) || "anon";
      const rl = checkRateLimit(`pub-read:${ip}`, { max: 120, windowMs: 60_000 });
      if (!rl.allowed) {
        return applyHeaders(customerHtml(renderErrorPage(429), 429), request);
      }
      const doc = await getPublicInvoiceByToken(pubInvMatch[1]);
      if (!doc) return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
      return applyHeaders(customerHtml(renderPublicInvoicePage({ doc })), request);
    }

    if (method === "GET" && (pathname === "/" && !user)) {
      return applyHeaders(html(renderMarketingHomePage()), request);
    }
    if (method === "GET" && pathname === "/welcome") {
      return applyHeaders(new Response(null, { status: 301, headers: { location: "/", "cache-control": "public, max-age=3600" } }), request);
    }
    if (method === "GET" && pathname === "/features") {
      return applyHeaders(html(renderFeaturesHubPage()), request);
    }
    const featureMatch = pathname.match(/^\/features\/(quotes|invoicing|payments|follow-up)$/);
    if (method === "GET" && featureMatch) {
      return applyHeaders(html(renderFeaturePage(featureMatch[1])), request);
    }
    if (method === "GET" && pathname === "/industries") {
      return applyHeaders(html(renderIndustriesHubPage()), request);
    }
    const industryMatch = pathname.match(/^\/industries\/(plumbing|electrical|hvac|landscaping|cleaning|roofing|painting|pressure-washing|handyman|tree-service|fencing|concrete|remodeling|window-gutter|junk-removal|pool-service|pest-control|flooring)$/);
    if (method === "GET" && industryMatch) {
      return applyHeaders(html(renderIndustryPage(industryMatch[1])), request);
    }
    if (method === "GET" && pathname === "/customers") {
      return applyHeaders(html(renderCustomersHubPage()), request);
    }
    const csMatch = pathname.match(/^\/customers\/(plumbing-owner|exterior-crew)$/);
    if (method === "GET" && csMatch) {
      return applyHeaders(html(renderCaseStudyPage(csMatch[1])), request);
    }
    if (method === "GET" && pathname === "/switch") {
      return applyHeaders(html(renderSwitchPage()), request);
    }
    const cmpMatch = pathname.match(/^\/compare\/(jobber|joist)$/);
    if (method === "GET" && cmpMatch) {
      return applyHeaders(html(renderComparePage(cmpMatch[1])), request);
    }
    if (method === "GET" && pathname === "/guides") {
      return applyHeaders(html(renderGuidesIndexPage()), request);
    }
    if (method === "GET" && pathname === "/templates") {
      return applyHeaders(html(renderTemplatesIndexPage()), request);
    }
    if (method === "GET" && (pathname.startsWith("/guides/") || pathname.startsWith("/templates/") || pathname.startsWith("/compare/"))) {
      const seoHtml = renderSeoPage(pathname);
      if (seoHtml) return applyHeaders(html(seoHtml), request);
    }
    if (method === "GET" && pathname === "/about") {
      return applyHeaders(html(renderAboutPage()), request);
    }
    if (method === "GET" && pathname === "/quote-templates") {
      return applyHeaders(html(renderQuoteTemplatesHubPage()), request);
    }
    const qtMatch = pathname.match(/^\/quote-templates\/([a-z-]+)$/);
    if (method === "GET" && qtMatch && QUOTE_TEMPLATE_SLUGS.includes(qtMatch[1])) {
      return applyHeaders(html(renderQuoteTemplatePage(qtMatch[1])), request);
    }
    if (method === "GET" && pathname === "/contact") {
      return applyHeaders(html(renderContactPage()), request);
    }
    if (method === "GET" && /^\/calculators\/.+\/$/.test(pathname)) {
      const clean = pathname.replace(/\/+$/, "");
      return applyHeaders(new Response(null, { status: 308, headers: { location: clean + url.search } }), request);
    }
    if (method === "GET" && pathname === "/calculators/") {
      return applyHeaders(new Response(null, { status: 308, headers: { location: "/calculators" + url.search } }), request);
    }
    if (method === "GET" && pathname === "/calculators") {
      return applyHeaders(html(renderCalculatorsHubPage()), request);
    }
    const calcMatch = pathname.match(/^\/calculators\/([a-z-]+)$/);
    if (method === "GET" && calcMatch) {
      if (!CALCULATOR_SLUGS.includes(calcMatch[1])) {
        return applyHeaders(html(renderNotFoundPage(), 404), request);
      }
      return applyHeaders(html(renderCalculatorPage(calcMatch[1])), request);
    }
    if (method === "GET" && pathname === "/free-quote-generator") {
      return applyHeaders(html(renderFreeQuoteGeneratorPage({ loggedIn: Boolean(user) })), request);
    }
    const genMatch = pathname.match(/^\/free-quote-generator\/([a-z-]+)$/);
    if (method === "GET" && genMatch) {
      if (!QUOTE_TEMPLATE_SLUGS.includes(genMatch[1])) {
        return applyHeaders(html(renderNotFoundPage(), 404), request);
      }
      return applyHeaders(html(renderFreeQuoteGeneratorPage({ trade: genMatch[1], loggedIn: Boolean(user) })), request);
    }
    if (method === "GET" && pathname === "/demo") {
      return applyHeaders(new Response(null, { status: 301, headers: { location: "/free-quote-generator", "cache-control": "public, max-age=3600" } }), request);
    }
    if (method === "POST" && (pathname === "/api/demo-requests" || pathname === "/api/contact")) {
      const ip = clientIp(request) || "anon";
      const rl = checkRateLimit(`demo:${ip}`, { max: 5, windowMs: 15 * 60_000 });
      if (!rl.allowed) {
        const msg = "Too many demo requests from this network. Wait a few minutes and try again.";
        const rlHeaders = { "retry-after": String(rl.retryAfterSeconds) };
        if (wantsJson(request)) return applyHeaders(json({ error: msg }, 429, rlHeaders), request);
        return applyHeaders(html(renderContactPage({ error: msg }), 429, rlHeaders), request);
      }
      const body = await readBody(request);
      if (String(body.company_website || "").trim()) {
        if (wantsJson(request)) return applyHeaders(json({ ok: true }, 201), request);
        return applyHeaders(redirect(pathname === "/api/contact" ? "/thanks/contact" : "/thanks/demo"), request);
      }
      try {
        const saved = await createDemoRequest({
          name: body.name,
          email: body.email,
          trade: body.trade,
          crewSize: body.crew_size,
          message: body.message,
          ipAddress: ip,
        });
        if (wantsJson(request)) return applyHeaders(json({ ok: true, id: saved.id }, 201), request);
        return applyHeaders(redirect(pathname === "/api/contact" ? "/thanks/contact" : "/thanks/demo"), request);
      } catch (err) {
        if (wantsJson(request)) return applyHeaders(json({ error: err.message }, err.statusCode || 400), request);
        return applyHeaders(html(renderContactPage({ error: err.message, values: body }), err.statusCode || 400), request);
      }
    }
    if (method === "GET" && pathname === "/security") {
      return applyHeaders(html(renderSecurityPage()), request);
    }
    if (method === "GET" && pathname === "/how-it-works") {
      return applyHeaders(html(renderHowItWorksPage()), request);
    }
    if (method === "GET" && pathname === "/help") {
      return applyHeaders(new Response(null, { status: 301, headers: { location: "/how-it-works", "cache-control": "public, max-age=3600" } }), request);
    }
    if (method === "GET" && pathname === "/pricing") {
      const notice =
        url.searchParams.get("billing") === "cancel"
          ? "Checkout was canceled. You can keep using the free plan."
          : url.searchParams.get("checkout") === "unavailable"
            ? "Checkout is not connected yet."
            : "";
      return applyHeaders(html(renderMarketingPricingPage({ user, billingReady, notice })), request);
    }
    if (method === "GET" && pathname === "/terms") {
      return applyHeaders(new Response(null, { status: 301, headers: { location: "/legal/terms", "cache-control": "public, max-age=3600" } }), request);
    }
    if (method === "GET" && pathname === "/privacy") {
      return applyHeaders(new Response(null, { status: 301, headers: { location: "/legal/privacy", "cache-control": "public, max-age=3600" } }), request);
    }
    const legalMatch = pathname.match(/^\/legal\/(terms|privacy|dpa|cookies)$/);
    if (method === "GET" && legalMatch) {
      return applyHeaders(html(renderLegalPage(legalMatch[1])), request);
    }
    const thanksMatch = pathname.match(/^\/thanks\/(demo|contact|signup)$/);
    if (method === "GET" && thanksMatch) {
      return applyHeaders(html(renderThanksPage(thanksMatch[1])), request);
    }
    if (method === "GET" && pathname === "/status") {
      let dbOk = false;
      try { await sql("SELECT 1 AS ok"); dbOk = true; } catch { dbOk = false; }
      return applyHeaders(html(renderStatusPage({ dbOk, checkedAt: new Date().toISOString() }), dbOk ? 200 : 503), request);
    }
    if (method === "GET" && pathname === "/404") {
      return applyHeaders(html(renderErrorPage(404), 404), request);
    }
    if (method === "GET" && pathname === "/500") {
      return applyHeaders(html(renderErrorPage(500), 500), request);
    }

    if (pathname === "/signup") {
      if (method === "GET") {
        if (user) return applyHeaders(redirect("/"), request);
        return applyHeaders(html(renderAuthPage({ mode: "signup", values: signupSourceFrom(request, url) })), request);
      }
      if (method === "POST") {
        const ip = clientIp(request) || "anon";
        const rl = checkRateLimit(`signup:${ip}`, { max: 10, windowMs: 15 * 60_000 });
        if (!rl.allowed) {
          const msg = "Too many signup attempts from this network. Wait a few minutes and try again.";
          const rlHeaders = { "retry-after": String(rl.retryAfterSeconds) };
          if (wantsJson(request)) return applyHeaders(json({ error: msg }, 429, rlHeaders), request);
          return applyHeaders(html(renderAuthPage({ mode: "signup", error: msg }), 429, rlHeaders), request);
        }
        const body = await readBody(request);
        try {
          const created = await createUser({
            email: body.email,
            password: body.password,
            businessName: body.business_name,
            source: signupSourceFrom(request, url, body),
          });
          if (created.created && created.user?.id) {
            const kqSid = String(body.kq_sid || "").trim().slice(0, 64);
            if (kqSid) {
              sql(
                "UPDATE analytics_sessions SET user_id = COALESCE(user_id, $1) WHERE session_id = $2",
                [created.user.id, kqSid],
              ).catch(() => {});
            }
            trackServerEvent(request, { userId: created.user.id, eventName: "signup_completed", path: "/signup", label: created.user.business_name || "" });
          }
          const notice = "If this email can be used, the account is ready. Log in to continue.";
          if (created.created && created.user?.id) {
            if (sessionToken) await deleteSession(sessionToken);
            const sess = await createSession(created.user.id, { recoveryFlash: created.recoveryCode || "" });
            const signupRedirect = redirect("/setup?step=1");
            const signupHeaders = new Headers(signupRedirect.headers);
            signupHeaders.append("set-cookie", sessionCookie(sess.token, request));
            const draftCookie = generatorDraftCookie(body.generator_draft, request);
            if (draftCookie) signupHeaders.append("set-cookie", draftCookie);
            return applyHeaders(new Response(null, { status: 303, headers: signupHeaders }), request);
          }
          if (wantsJson(request)) return applyHeaders(json({ ok: true, notice }), request);
          return applyHeaders(redirect("/login?notice=signup"), request);
        } catch (err) {
          if (wantsJson(request)) return applyHeaders(json({ error: err.message }, 400), request);
          return applyHeaders(
            html(renderAuthPage({ mode: "signup", error: err.message, values: { email: body.email, business_name: body.business_name, ...signupSourceFrom(request, url, body) } }), 400),
            request,
          );
        }
      }
    }

    if (pathname === "/login") {
      if (method === "GET") {
        const next = safeNextPath(url.searchParams.get("next"));
        if (user) return applyHeaders(redirect(next || "/"), request);
        const notice =
          url.searchParams.get("notice") === "signup"
            ? "If this email can be used, the account is ready. Log in to continue."
            : "";
        return applyHeaders(html(renderAuthPage({ mode: "login", notice, values: { next } })), request);
      }
      if (method === "POST") {
        const ip = clientIp(request);
        if (ip) {
          const rl = checkRateLimit(`login-ip:${ip}`, { max: 40, windowMs: 15 * 60_000 });
          if (!rl.allowed) {
            const msg = "Too many tries from this network. Wait 15 minutes and try again.";
            const rlHeaders = { "retry-after": String(rl.retryAfterSeconds) };
            if (wantsJson(request)) return applyHeaders(json({ error: msg }, 429, rlHeaders), request);
            return applyHeaders(html(renderAuthPage({ mode: "login", error: msg }), 429, rlHeaders), request);
          }
        }
        const body = await readBody(request);
        const email = typeof body.email === "string" ? body.email : "";
        const next = safeNextPath(body.next);
        const ipKey = clientKey(request, email);
        const delayKey = emailDelayKey(email);
        const existingLock = ipKey ? await getLoginLock(ipKey) : { locked: false, failCount: 0 };
        if (existingLock.locked) {
          await sleep(loginDelayMs(existingLock.failCount, true));
          const message = "Too many tries from this network. Wait 15 minutes and try again.";
          if (wantsJson(request)) return applyHeaders(json({ error: message }, 429), request);
          return applyHeaders(html(renderAuthPage({ mode: "login", error: message, values: { email, next } }), 429), request);
        }
        const authed = await authenticateUser(body.email, body.password);
        if (!authed) {
          const emailFail = delayKey ? await recordLoginFailure(delayKey, { lock: false }) : { failCount: 0, locked: false };
          const ipFail = ipKey ? await recordLoginFailure(ipKey, { lock: true }) : { failCount: 0, locked: false };
          const failCount = Math.max(emailFail.failCount || 0, ipFail.failCount || 0);
          await sleep(loginDelayMs(failCount, Boolean(ipFail.locked)));
          const blocked = Boolean(ipFail.locked);
          const message = blocked
            ? "Too many tries from this network. Wait 15 minutes and try again."
            : "Email or password did not match.";
          const status = blocked ? 429 : 401;
          if (wantsJson(request)) return applyHeaders(json({ error: message }, status), request);
          return applyHeaders(html(renderAuthPage({ mode: "login", error: message, values: { email, next } }), status), request);
        }
        if (delayKey) await clearLoginFailures(delayKey);
        if (ipKey) await clearLoginFailures(ipKey);
        if (sessionToken) await deleteSession(sessionToken);
        const sess = await createSession(authed.id);
        trackServerEvent(request, { userId: authed.id, eventName: "login", path: "/login", label: authed.business_name || "" });
        const headers = { "set-cookie": sessionCookie(sess.token, request) };
        if (wantsJson(request)) return applyHeaders(json({ user: authed }, 200, headers), request);
        return applyHeaders(redirect(next || "/", headers), request);
      }
    }

    if (pathname === "/forgot") {
      if (method === "GET") return applyHeaders(html(renderAuthPage({ mode: "forgot" })), request);
      if (method === "POST") {
        const ip = clientIp(request);
        if (ip) {
          const rl = checkRateLimit(`forgot-ip:${ip}`, { max: 20, windowMs: 15 * 60_000 });
          if (!rl.allowed) {
            const msg = "Too many tries from this network. Wait 15 minutes and try again.";
            return applyHeaders(html(renderAuthPage({ mode: "forgot", error: msg }), 429, { "retry-after": String(rl.retryAfterSeconds) }), request);
          }
        }
        const body = await readBody(request);
        const ipKey = clientKey(request, body.email);
        const delayKey = emailDelayKey(body.email);
        const existingLock = ipKey ? await getLoginLock(`recover:${ipKey}`) : { locked: false, failCount: 0 };
        if (existingLock.locked) {
          await sleep(loginDelayMs(existingLock.failCount, true));
          const message = "Too many tries from this network. Wait 15 minutes and try again.";
          return applyHeaders(html(renderAuthPage({ mode: "forgot", error: message, values: { email: body.email } }), 429), request);
        }
        try {
          const recovered = await consumeRecoveryCode(body.email, body.recovery_code, body.password);
          if (delayKey) await clearLoginFailures(delayKey);
          if (ipKey) await clearLoginFailures(`recover:${ipKey}`);
          return applyHeaders(
            html(renderAuthPage({ mode: "recovery-done", recoveryCode: recovered.recoveryCode, notice: "Password updated. Save this new recovery code, then log in." })),
            request,
          );
        } catch (err) {
          const emailFail = delayKey ? await recordLoginFailure(`recover:${delayKey}`, { lock: false }) : { failCount: 0 };
          const ipFail = ipKey ? await recordLoginFailure(`recover:${ipKey}`, { lock: true }) : { failCount: 0, locked: false };
          await sleep(loginDelayMs(Math.max(emailFail.failCount || 0, ipFail.failCount || 0), Boolean(ipFail.locked)));
          const message = ipFail.locked
            ? "Too many tries from this network. Wait 15 minutes and try again."
            : "Email or recovery code did not match.";
          return applyHeaders(
            html(renderAuthPage({ mode: "forgot", error: message, values: { email: body.email } }), ipFail.locked ? 429 : 400),
            request,
          );
        }
      }
    }

    if (pathname === "/reset") {
      if (method === "GET") {
        if (!isDevResetVisible() && !url.searchParams.get("token")) {
          return applyHeaders(html(renderAuthPage({ mode: "forgot" })), request);
        }
        return applyHeaders(html(renderAuthPage({ mode: "reset", values: { token: url.searchParams.get("token") || "" } })), request);
      }
      if (method === "POST") {
        const ip = clientIp(request) || "anon";
        const rl = checkRateLimit(`reset:${ip}`, { max: 15, windowMs: 15 * 60_000 });
        if (!rl.allowed) {
          return applyHeaders(
            html(renderAuthPage({ mode: "reset", error: "Too many tries from this network. Wait 15 minutes and try again." }), 429, { "retry-after": String(rl.retryAfterSeconds) }),
            request,
          );
        }
        const body = await readBody(request);
        try {
          await consumePasswordReset(body.token, body.password);
          return applyHeaders(redirect("/login"), request);
        } catch (err) {
          return applyHeaders(html(renderAuthPage({ mode: "reset", error: err.message, values: { token: body.token } }), 400), request);
        }
      }
    }

    if (pathname === "/logout" && method === "POST") {
      if (sessionToken) await deleteSession(sessionToken);
      return applyHeaders(redirect("/login", { "set-cookie": sessionCookie("", request, 0) }), request);
    }

    if (pathname.startsWith("/e/") || pathname.startsWith("/q/") || pathname.startsWith("/i/")) {
      return applyHeaders(customerHtml(renderNotFoundPage({ customer: true }), 404), request);
    }

    if (pathname === "/api/admin/signup-sources.csv" && method === "GET") {
      const ip = clientIp(request) || "anon";
      const rl = checkRateLimit(`admin:${ip}`, { max: 20, windowMs: 15 * 60_000 });
      if (!rl.allowed) return applyHeaders(json({ error: "Too many requests." }, 429, { "retry-after": String(rl.retryAfterSeconds) }), request);
      const expected = (process.env.KOVAQUOTE_ADMIN_EXPORT_TOKEN || "").trim();
      const provided = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
      if (!expected || !provided || !safeEqualStrings(provided, expected)) return applyHeaders(json({ error: "Not found." }, 404), request);
      const rows = await signupSourceCounts();
      const header = ["utm_source", "utm_medium", "utm_campaign", "referrer_host", "signups", "free", "monthly", "yearly"];
      const lines = [header.join(",")];
      for (const row of rows) {
        lines.push(header.map((key) => csvCell(row[key])).join(","));
      }
      return applyHeaders(
        new Response(lines.join("\r\n") + "\r\n", {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="kovaquote-signup-sources.csv"',
            "cache-control": "no-store",
          },
        }),
        request,
      );
    }

    if (!user) {
      if (pathname.startsWith("/api/")) return applyHeaders(json({ error: "Authentication required." }, 401), request);
      if (isOwnerPath(pathname)) return applyHeaders(redirect("/login"), request);
      return applyHeaders(html(renderErrorPage(404), 404), request);
    }

    if (pathname === "/billing/checkout" && method === "POST") {
      const body = await readBody(request);
      if (user.plan === "monthly" || user.plan === "yearly") {
        if (user.stripe_customer_id && billingReady) {
          try {
            const portal = await createPortalSession({ user, request });
            return applyHeaders(redirect(portal.url), request);
          } catch {
            return applyHeaders(redirect("/settings"), request);
          }
        }
        return applyHeaders(redirect("/settings"), request);
      }
      try {
        const session = await createCheckoutSession({ user, plan: body.plan, request });
        trackServerEvent(request, { userId: user.id, eventName: "checkout_started", path: "/billing/checkout", label: String(body.plan || ""), metadata: { plan: body.plan } });
        return applyHeaders(redirect(session.url), request);
      } catch (err) {
        if (err.code === "CHECKOUT_UNAVAILABLE" || !billingReady) {
          return applyHeaders(html(renderMarketingPricingPage({ user, billingReady: false, notice: "Checkout is not connected yet." })), request);
        }
        const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
        const notice = status < 500 ? err.message : "Could not start checkout right now. Please try again.";
        return applyHeaders(html(renderMarketingPricingPage({ user, billingReady, notice }), status), request);
      }
    }
    if (pathname === "/billing/portal" && method === "POST") {
      try {
        const session = await createPortalSession({ user, request });
        return applyHeaders(redirect(session.url), request);
      } catch (err) {
        const savedItems = await listSavedItems(user.id);
        const unavailable = err?.code === "CHECKOUT_UNAVAILABLE" || !billingReady;
        const error = unavailable ? "Checkout is not connected yet." : "Could not open billing settings right now. Please try again.";
        return applyHeaders(html(renderSettingsPage({ user, savedItems, billingReady, error }), unavailable ? 200 : 500), request);
      }
    }

    // Guided 5-Step Setup & Feature Tour Wizard (/setup?step=1..5)
    if (pathname === "/setup" && method === "GET") {
      const requestedStep = Number.parseInt(url.searchParams.get("step") || "", 10);
      const defaultStep = user.onboarding_completed_at ? 1 : Math.max(1, Math.min(5, user.onboarding_step || 1));
      const step = Number.isInteger(requestedStep) && requestedStep >= 1 && requestedStep <= 5 ? requestedStep : defaultStep;
      const savedItems = await listSavedItems(user.id);
      const noticeMap = {
        preset: "Trade starter services added! Edit or remove any item below.",
        added: "Service added to your price book.",
        removed: "Service removed.",
      };
      const notice = noticeMap[url.searchParams.get("notice")] || "";
      const recoveryCode = step === 1 && sessionToken ? await consumeRecoveryFlash(sessionToken) : "";
      return applyHeaders(html(renderSetupWizardPage({ user, step, savedItems, notice, recoveryCode })), request);
    }

    if (pathname === "/setup/step/1" && method === "POST") {
      const body = await readBody(request);
      try {
        await updateSetupProfile(user.id, {
          businessName: body.business_name,
          businessPhone: body.business_phone,
          businessEmail: body.business_email,
          serviceTrade: body.service_trade,
          defaultTaxPercent: body.default_tax_percent,
          defaultExpiryDays: body.default_expiry_days,
          defaultTerms: body.default_terms,
          timezone: body.timezone,
        });
        return applyHeaders(redirect("/setup?step=2"), request);
      } catch (err) {
        return applyHeaders(html(renderSetupWizardPage({ user, step: 1, error: err.message, submitted: body }), 400), request);
      }
    }

    if (pathname === "/setup/step/2" && method === "POST") {
      const body = await readBody(request);
      try {
        let paymentMethods = extractPaymentMethodsFromBody(body);
        if (paymentMethods === undefined) {
          const count = Math.min(12, Math.max(0, Number.parseInt(String(body.pm_count || "0"), 10) || 0));
          paymentMethods = [];
          for (let i = 0; i < count; i++) {
            const type = String(body[`pm_type_${i}`] || "custom").trim();
            const label = String(body[`pm_label_${i}`] || "").trim();
            const itemUrl = String(body[`pm_url_${i}`] || "").trim();
            const instr = String(body[`pm_instructions_${i}`] || "").trim();
            const id = String(body[`pm_id_${i}`] || `wiz_${i + 1}`).trim();
            const qrEnabled = body[`pm_qr_${i}`] === "1" || body[`pm_qr_${i}`] === "true" || body[`pm_qr_${i}`] === "on";
            if (!label && !itemUrl && !instr) continue;
            paymentMethods.push({ id, type, label, url: itemUrl, instructions: instr, qr_enabled: qrEnabled, enabled: true, order: i });
          }
        }
        await updatePaymentSettings(user.id, {
          paymentInstructions: body.payment_instructions,
          paymentMethods,
        });
        await setOnboardingStep(user.id, 3);
        return applyHeaders(redirect("/setup?step=3"), request);
      } catch (err) {
        return applyHeaders(html(renderSetupWizardPage({ user, step: 2, error: err.message, submitted: body }), 400), request);
      }
    }

    if (pathname === "/setup/step/3/preset" && method === "POST") {
      const body = await readBody(request);
      try {
        await applyTradeStarterPresets(user.id, body.trade);
        return applyHeaders(redirect("/setup?step=3&notice=preset"), request);
      } catch (err) {
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(html(renderSetupWizardPage({ user, step: 3, savedItems, error: err.message }), 400), request);
      }
    }

    if (pathname === "/setup/step/3/add" && method === "POST") {
      const body = await readBody(request);
      try {
        await createSavedItem(user.id, body);
        return applyHeaders(redirect("/setup?step=3&notice=added"), request);
      } catch (err) {
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(html(renderSetupWizardPage({ user, step: 3, savedItems, error: err.message, submitted: body }), 400), request);
      }
    }

    const setupDelSvc = pathname.match(/^\/setup\/step\/3\/delete\/(\d+)$/);
    if (setupDelSvc && method === "POST") {
      const deleted = await deleteSavedItem(user.id, Number(setupDelSvc[1]));
      if (!deleted) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
      return applyHeaders(redirect("/setup?step=3&notice=removed"), request);
    }

    if (pathname === "/setup/step/3/next" && method === "POST") {
      await setOnboardingStep(user.id, 4);
      return applyHeaders(redirect("/setup?step=4"), request);
    }

    if (pathname === "/setup/complete" && method === "POST") {
      await completeOnboardingWizard(user.id);
      return applyHeaders(redirect("/setup?step=5"), request);
    }

        if (method === "POST" && pathname === "/onboarding/toggle") {
      const body = await readBody(request);
      const dismissed = body.dismissed === "1" || body.dismissed === "true" || body.dismissed === true;
      await setOnboardingDismissed(user.id, dismissed);
      return applyHeaders(redirect("/"), request);
    }

    if (method === "GET" && pathname === "/") {
      const filter = ["all", "estimates", "invoices"].includes(url.searchParams.get("filter"))
        ? url.searchParams.get("filter")
        : "all";
      const [records, usage, onboarding] = await Promise.all([
        listWorkspaceRecords(user.id),
        getPlanUsage(user),
        getOnboardingState(user.id, user),
      ]);
      const sort = normalizeWorkspaceSort(url.searchParams.get("sort"));
      const noticeParam = url.searchParams.get("notice");
      const notice =
        noticeParam === "invoice_deleted"
          ? "Invoice deleted."
          : workspaceNotice(url);
      return applyHeaders(
        html(renderHomePage({ user, records, filter, usage, sort, notice, basePath: "/", onboarding, query: url.searchParams.get("q") || "" })),
        request,
      );
    }

    if (method === "GET" && pathname === "/estimates") {
      const requested = url.searchParams.get("filter");
      const filter = ["all", "estimates", "invoices"].includes(requested) ? requested : "estimates";
      const [records, usage, onboarding] = await Promise.all([
        listWorkspaceRecords(user.id),
        getPlanUsage(user),
        getOnboardingState(user.id, user),
      ]);
      const sort = normalizeWorkspaceSort(url.searchParams.get("sort"));
      return applyHeaders(
        html(renderHomePage({ user, records, filter, usage, sort, notice: workspaceNotice(url), basePath: "/estimates", onboarding, query: url.searchParams.get("q") || "" })),
        request,
      );
    }

    // Clients directory CRUD
    if (pathname === "/clients") {
      if (method === "GET") {
        const clients = await listClients(user.id);
        const noticeMap = { created: "Client saved.", updated: "Client updated.", deleted: "Client deleted." };
        const notice = noticeMap[url.searchParams.get("notice")] || "";
        return applyHeaders(html(renderClientsPage({ user, clients, notice, query: url.searchParams.get("q") || "" })), request);
      }
      if (method === "POST") {
        const body = await readBody(request);
        try {
          await createClient(user.id, body);
          return applyHeaders(redirect("/clients?notice=created"), request);
        } catch (err) {
          const clients = await listClients(user.id);
          return applyHeaders(html(renderClientsPage({ user, clients, error: err.message, submitted: body }), 400), request);
        }
      }
    }

    const clientRoute = pathname.match(/^\/clients\/(\d+)\/(edit|delete)$/);
    if (clientRoute) {
      const clientId = Number(clientRoute[1]);
      const sub = clientRoute[2];
      if (sub === "edit" && method === "GET") {
        const client = await getClientForOwner(user.id, clientId);
        if (!client) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        return applyHeaders(html(renderClientEditPage({ user, client })), request);
      }
      if (sub === "edit" && method === "POST") {
        const body = await readBody(request);
        try {
          const updated = await updateClient(user.id, clientId, body);
          if (!updated) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(redirect("/clients?notice=updated"), request);
        } catch (err) {
          const client = await getClientForOwner(user.id, clientId);
          if (!client) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(html(renderClientEditPage({ user, client, error: err.message, submitted: body }), 400), request);
        }
      }
      if (sub === "delete" && method === "POST") {
        const deleted = await deleteClient(user.id, clientId);
        if (!deleted) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        return applyHeaders(redirect("/clients?notice=deleted"), request);
      }
    }

    // Saved Services / Price Book CRUD
    if (pathname === "/services") {
      if (method === "GET") {
        const savedItems = await listSavedItems(user.id);
        const editId = Number.parseInt(url.searchParams.get("edit") || "", 10);
        const editItem = Number.isInteger(editId) ? savedItems.find((s) => s.id === editId) || null : null;
        const noticeMap = { created: "Service saved.", updated: "Service updated.", deleted: "Service deleted." };
        const notice = noticeMap[url.searchParams.get("notice")] || "";
        return applyHeaders(html(renderServicesPage({ user, savedItems, notice, editItem })), request);
      }
      if (method === "POST") {
        const body = await readBody(request);
        try {
          await createSavedItem(user.id, body);
          return applyHeaders(redirect("/services?notice=created"), request);
        } catch (err) {
          const savedItems = await listSavedItems(user.id);
          return applyHeaders(html(renderServicesPage({ user, savedItems, error: err.message, submitted: body }), 400), request);
        }
      }
    }

    const serviceRoute = pathname.match(/^\/(?:services|settings\/saved-items)\/(\d+)\/(edit|delete)$/);
    if (serviceRoute && pathname.startsWith("/services/")) {
      const itemId = Number(serviceRoute[1]);
      const sub = serviceRoute[2];
      if (sub === "edit" && method === "POST") {
        const body = await readBody(request);
        try {
          const updated = await updateSavedItem(user.id, itemId, body);
          if (!updated) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(redirect("/services?notice=updated"), request);
        } catch (err) {
          const savedItems = await listSavedItems(user.id);
          const editItem = await getSavedItemForOwner(user.id, itemId);
          return applyHeaders(html(renderServicesPage({ user, savedItems, error: err.message, editItem }), 400), request);
        }
      }
      if (sub === "delete" && method === "POST") {
        const deleted = await deleteSavedItem(user.id, itemId);
        if (!deleted) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        return applyHeaders(redirect("/services?notice=deleted"), request);
      }
    }

    if (method === "GET" && pathname === "/unpaid") {
      const invoices = await listUnpaidInvoices(user.id);
      return applyHeaders(html(renderUnpaidInvoicesPage({ user, invoices, baseUrl })), request);
    }

    if (method === "GET" && pathname === "/api/unpaid") {
      const invoices = await listUnpaidInvoices(user.id);
      return applyHeaders(json({ invoices }), request);
    }

    if (method === "GET" && pathname === "/api/export.csv") {
      const records = await listWorkspaceRecords(user.id);
      return applyHeaders(
        new Response(buildCsvExport(records), {
          status: 200,
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": 'attachment; filename="kovaquote-export.csv"',
            "cache-control": "no-store",
          },
        }),
        request,
      );
    }

    if (pathname === "/api/estimates" && method === "POST") {
      const body = await readBody(request);
      try {
        const est = await createEstimate(user, body);
        trackServerEvent(request, { userId: user.id, eventName: "estimate_created", path: "/api/estimates", label: `#${est.doc_number}`, metadata: { estimateId: est.id, totalCents: est.total_cents } });
        return applyHeaders(json({ estimate: est }, 201), request);
      } catch (err) {
        if (err?.statusCode === 402) trackServerEvent(request, { userId: user.id, eventName: "free_limit_hit", path: "/api/estimates" });
        return applyHeaders(json({ error: err.message, code: err.code || undefined }, err.statusCode || 400), request);
      }
    }

    const apiEstMatch = pathname.match(/^\/api\/estimates\/(\d+)(?:\/(mark-sent|send|convert|delete|status|approvals)(?:\/(\d+))?)?$/);
    if (apiEstMatch) {
      const estId = Number(apiEstMatch[1]);
      const sub = apiEstMatch[2];
      const apiRecordId = apiEstMatch[3];
      if (sub === "approvals" && method === "GET") {
        const est = await getEstimateForOwner(user.id, estId);
        if (!est) return applyHeaders(json({ error: "Not found." }, 404), request);
        if (apiRecordId) {
          const rec = (est.approval_records || []).find((r) => r.id === Number(apiRecordId));
          if (!rec) return applyHeaders(json({ error: "Not found." }, 404), request);
          return applyHeaders(json({ approval: rec }), request);
        }
        return applyHeaders(json({ approvals: est.approval_records || [] }), request);
      }
      if (!sub && method === "GET") {
        const est = await getEstimateForOwner(user.id, estId);
        if (!est) return applyHeaders(json({ error: "Not found." }, 404), request);
        return applyHeaders(json({ estimate: est }), request);
      }
      if (!sub && method === "PATCH") {
        const body = await readBody(request);
        try {
          const est = await updateEstimate(user.id, estId, body);
          if (!est) return applyHeaders(json({ error: "Not found." }, 404), request);
          return applyHeaders(json({ estimate: est }), request);
        } catch (err) {
          return applyHeaders(json({ error: err.message }, err.statusCode || 400), request);
        }
      }
      if ((sub === "mark-sent" || sub === "send") && method === "POST") {
        try {
          const body = await readBody(request);
          const channel = body.channel ?? body.send_via ?? "";
          const est = await markEstimateSent(user.id, estId, channel);
          if (!est) return applyHeaders(json({ error: "Not found." }, 404), request);
          trackServerEvent(request, { userId: user.id, eventName: "estimate_sent", path: pathname, label: est.sent_via || channel || "link", metadata: { estimateId: est.id, via: est.sent_via || channel } });
          return applyHeaders(json({ estimate: est }), request);
        } catch (err) {
          return applyHeaders(json({ error: err.message }, 400), request);
        }
      }
      if (sub === "convert" && method === "POST") {
        try {
          const convertBody = await readBody(request).catch(() => ({}));
          const inv = await convertEstimateToInvoice(user.id, estId, convertBody.kind || "full");
          if (!inv) return applyHeaders(json({ error: "Not found." }, 404), request);
          trackServerEvent(request, { userId: user.id, eventName: "invoice_created", path: pathname, label: `#${inv.doc_number}`, metadata: { invoiceId: inv.id, totalCents: inv.total_cents } });
          return applyHeaders(json({ invoice: inv }, 201), request);
        } catch (err) {
          return applyHeaders(json({ error: err.message }, 400), request);
        }
      }
      if ((!sub && method === "DELETE") || (sub === "delete" && method === "POST")) {
        const deleted = await deleteEstimate(user.id, estId);
        if (!deleted) return applyHeaders(json({ error: "Not found." }, 404), request);
        return applyHeaders(
          json({ ok: true, deleted: { id: deleted.id, doc_number: deleted.doc_number }, invoice_kept: deleted.invoice_id }),
          request,
        );
      }
      if (sub === "status" && (method === "POST" || method === "PATCH")) {
        const body = await readBody(request);
        try {
          const est = await setEstimateStatus(user.id, estId, body.status ?? body.stage ?? "");
          if (!est) return applyHeaders(json({ error: "Not found." }, 404), request);
          return applyHeaders(json({ estimate: est }), request);
        } catch (err) {
          return applyHeaders(json({ error: err.message }, err.statusCode || 400), request);
        }
      }
    }

    const apiInvMatch = pathname.match(/^\/api\/invoices\/(\d+)(?:\/(mark-paid|mark-unpaid|mark-sent|send|reminded))?$/);
    if (apiInvMatch) {
      const invId = Number(apiInvMatch[1]);
      const sub = apiInvMatch[2];
      if (!sub && method === "GET") {
        const inv = await getInvoiceForOwner(user.id, invId);
        if (!inv) return applyHeaders(json({ error: "Not found." }, 404), request);
        return applyHeaders(json({ invoice: inv }), request);
      }
      if (sub === "mark-paid" && method === "POST") {
        const inv = await setInvoiceStatus(user.id, invId, "paid");
        if (!inv) return applyHeaders(json({ error: "Not found." }, 404), request);
        trackServerEvent(request, { userId: user.id, eventName: "invoice_paid", path: pathname, label: `#${inv.doc_number}`, metadata: { invoiceId: inv.id, totalCents: inv.total_cents } });
        return applyHeaders(json({ invoice: inv }), request);
      }
      if (sub === "mark-unpaid" && method === "POST") {
        const inv = await setInvoiceStatus(user.id, invId, "unpaid");
        if (!inv) return applyHeaders(json({ error: "Not found." }, 404), request);
        return applyHeaders(json({ invoice: inv }), request);
      }
      if ((sub === "mark-sent" || sub === "send") && method === "POST") {
        const body = await readBody(request);
        const channel = body.channel ?? body.send_via ?? "";
        const inv = await markInvoiceSent(user.id, invId, channel);
        if (!inv) return applyHeaders(json({ error: "Not found." }, 404), request);
        trackServerEvent(request, { userId: user.id, eventName: "invoice_sent", path: pathname, label: inv.sent_via || channel || "link", metadata: { invoiceId: inv.id, via: inv.sent_via || channel } });
        return applyHeaders(json({ invoice: inv }), request);
      }
      if (sub === "reminded" && method === "POST") {
        try {
          const inv = await markInvoiceReminded(user.id, invId);
          if (!inv) return applyHeaders(json({ error: "Not found." }, 404), request);
          return applyHeaders(json({ invoice: inv }), request);
        } catch (err) {
          return applyHeaders(json({ error: err.message }, err.statusCode || 400), request);
        }
      }
    }

    if (method === "GET" && pathname === "/estimates/new") {
      const usage = await getPlanUsage(user);
      if (usage.atLimit) {
        trackServerEvent(request, { userId: user.id, eventName: "free_limit_hit", path: "/estimates/new" });
        return applyHeaders(html(renderLimitPage({ user, usage, billingReady }), 402), request);
      }
      const [savedItems, clients] = await Promise.all([listSavedItems(user.id), listClients(user.id)]);
      const prefillId = Number.parseInt(url.searchParams.get("client_id") || "", 10);
      const prefillClient = Number.isInteger(prefillId) ? clients.find((c) => c.id === prefillId) || null : null;
      return applyHeaders(html(renderEstimateBuilderPage({ user, estimate: null, savedItems, clients, prefillClient, usage })), request);
    }

    if (method === "POST" && pathname === "/estimates/save") {
      const body = await readBody(request);
      try {
        const est = await createEstimate(user, estimatePayloadFromBody(body));
        trackServerEvent(request, { userId: user.id, eventName: "estimate_created", path: "/estimates/save", label: `#${est.doc_number}`, metadata: { estimateId: est.id, totalCents: est.total_cents } });
        return finishEstimateSave(request, { user, est, body, billingReady });
      } catch (err) {
        if (err.statusCode === 402) {
          trackServerEvent(request, { userId: user.id, eventName: "free_limit_hit", path: "/estimates/save" });
          const usage = await getPlanUsage(user);
          return applyHeaders(html(renderLimitPage({ user, usage, billingReady }), 402), request);
        }
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(
          html(
            renderEstimateBuilderPage({
              user,
              estimate: null,
              savedItems,
              error: err.message,
              submitted: submittedFormValues(body),
            }),
            400,
          ),
          request,
        );
      }
    }

    const estRoute = pathname.match(/^\/estimates\/(\d+)(?:\/(edit|save|convert|send|accepted|approvals|delete|status|duplicate)(?:\/(\d+))?)?$/);
    if (estRoute) {
      const estId = Number(estRoute[1]);
      const sub = estRoute[2];
      const recordId = estRoute[3];
      if (!sub && method === "GET") {
        let est = await getEstimateForOwner(user.id, estId);
        if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        const sendChannel = normalizeSendChannel(url.searchParams.get("send"));
        if (sendChannel && (est.status === "draft" || est.status === "changes_requested")) {
          // Save & Send lands here. Open the customer link now so it works when the message arrives.
          try {
            est = (await markEstimateSent(user.id, estId, sendChannel)) || est;
          } catch {
            // Not ready to send; the page shows what is missing.
          }
        }
        const notice = url.searchParams.get("stage") === "updated" ? "Stage updated." : "";
        let referralPrompt = "";
        if ((est.status === "accepted" || est.status === "invoiced") && !user.referral_prompt_dismissed) {
          const accepted = await sql(
            "SELECT COUNT(*)::int AS n FROM estimates WHERE owner_id = $1 AND (status IN ('accepted', 'invoiced') OR approved_at IS NOT NULL)",
            [user.id],
          );
          if (Number(accepted[0]?.n || 0) >= 1) {
            const code = await ensureReferralCode(user.id);
            referralPrompt = renderReferralPrompt({ code, dismissible: true });
          }
        }
        return applyHeaders(
          html(renderEstimatePreviewPage({ user, estimate: est, baseUrl, sendChannel, notice, referralPrompt })),
          request,
        );
      }
      if ((sub === "accepted" || sub === "approvals") && method === "GET") {
        const found = await getApprovalRecordForOwner(user.id, estId, recordId || null);
        if (!found) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        return applyHeaders(
          html(renderAcceptedVersionPage({ user, estimate: found.estimate, record: found.record, records: found.records })),
          request,
        );
      }
      if (sub === "duplicate" && method === "POST") {
        try {
          const copy = await duplicateEstimate(user, estId);
          if (!copy) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(redirect(`/estimates/${copy.id}/edit`), request);
        } catch (err) {
          if (err.statusCode === 402) {
            const usage = await getPlanUsage(user);
            return applyHeaders(html(renderLimitPage({ user, usage, billingReady }), 402), request);
          }
          const est = await getEstimateForOwner(user.id, estId);
          if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(html(renderEstimatePreviewPage({ user, estimate: est, baseUrl, error: err.message }), 400), request);
        }
      }
      if (sub === "edit" && method === "GET") {
        const est = await getEstimateForOwner(user.id, estId);
        if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        const [savedItems, clients] = await Promise.all([listSavedItems(user.id), listClients(user.id)]);
        return applyHeaders(html(renderEstimateBuilderPage({ user, estimate: est, savedItems, clients })), request);
      }
      if (sub === "save" && method === "POST") {
        const body = await readBody(request);
        try {
          const est = await updateEstimate(user.id, estId, estimatePayloadFromBody(body));
          if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return finishEstimateSave(request, { user, est, body, billingReady });
        } catch (err) {
          const est = await getEstimateForOwner(user.id, estId);
          const savedItems = await listSavedItems(user.id);
          return applyHeaders(
            html(renderEstimateBuilderPage({ user, estimate: est, savedItems, error: err.message, submitted: submittedFormValues(body) }), 400),
            request,
          );
        }
      }
      if (sub === "send" && method === "POST") {
        try {
          const body = await readBody(request);
          const channel = body.channel ?? body.send_via ?? "";
          const est = await markEstimateSent(user.id, estId, channel);
          if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          trackServerEvent(request, { userId: user.id, eventName: "estimate_sent", path: pathname, label: est.sent_via || channel || "link", metadata: { estimateId: est.id, via: est.sent_via || channel } });
          return applyHeaders(redirect(`/estimates/${est.id}`), request);
        } catch (err) {
          const est = await getEstimateForOwner(user.id, estId);
          if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(html(renderEstimatePreviewPage({ user, estimate: est, baseUrl, error: err.message }), 400), request);
        }
      }
      if (sub === "convert" && method === "POST") {
        try {
          const convertBody = await readBody(request).catch(() => ({}));
          const inv = await convertEstimateToInvoice(user.id, estId, convertBody.kind || "full");
          if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          trackServerEvent(request, { userId: user.id, eventName: "invoice_created", path: pathname, label: `#${inv.doc_number}`, metadata: { invoiceId: inv.id, totalCents: inv.total_cents } });
          return applyHeaders(redirect(`/invoices/${inv.id}`), request);
        } catch (err) {
          const est = await getEstimateForOwner(user.id, estId);
          if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(html(renderEstimatePreviewPage({ user, estimate: est, baseUrl, error: err.message }), 400), request);
        }
      }
      if (sub === "delete" && method === "POST") {
        const body = await readBody(request);
        const est = await getEstimateForOwner(user.id, estId);
        if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        if (body.confirm !== "yes") {
          return applyHeaders(
            html(renderEstimatePreviewPage({ user, estimate: est, baseUrl, error: "Confirm the deletion to delete this estimate." }), 400),
            request,
          );
        }
        const deleted = await deleteEstimate(user.id, estId);
        if (!deleted) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        return applyHeaders(redirect(`/estimates?deleted=${deleted.doc_number}`), request);
      }
      if (sub === "status" && method === "POST") {
        const body = await readBody(request);
        try {
          const est = await setEstimateStatus(user.id, estId, body.status ?? body.stage ?? "");
          if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(redirect(`/estimates/${est.id}?stage=updated`), request);
        } catch (err) {
          const est = await getEstimateForOwner(user.id, estId);
          if (!est) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(
            html(renderEstimatePreviewPage({ user, estimate: est, baseUrl, error: err.message }), err.statusCode || 400),
            request,
          );
        }
      }
    }

    if (method === "GET" && pathname === "/invoices/new") {
      const [savedItems, clients] = await Promise.all([listSavedItems(user.id), listClients(user.id)]);
      const prefillId = Number.parseInt(url.searchParams.get("client_id") || "", 10);
      const prefillClient = Number.isInteger(prefillId) ? clients.find((c) => c.id === prefillId) || null : null;
      return applyHeaders(html(renderInvoiceBuilderPage({ user, invoice: null, savedItems, clients, prefillClient })), request);
    }

    if (method === "POST" && pathname === "/invoices/save") {
      const body = await readBody(request);
      try {
        const inv = await createStandaloneInvoice(user.id, invoicePayloadFromBody(body));
        trackServerEvent(request, { userId: user.id, eventName: "invoice_created", path: "/invoices/save", label: `#${inv.doc_number}`, metadata: { invoiceId: inv.id, totalCents: inv.total_cents, standalone: true } });
        return applyHeaders(redirect(`/invoices/${inv.id}?notice=created`), request);
      } catch (err) {
        const [savedItems, clients] = await Promise.all([listSavedItems(user.id), listClients(user.id)]);
        return applyHeaders(
          html(renderInvoiceBuilderPage({ user, invoice: null, savedItems, clients, error: err.message, submitted: submittedFormValues(body) }), 400),
          request,
        );
      }
    }

    const invRoute = pathname.match(/^\/invoices\/(\d+)(?:\/(edit|save|delete|mark-paid|mark-unpaid|reminded|send))?$/);
    if (invRoute) {
      const invId = Number(invRoute[1]);
      const sub = invRoute[2];
      if (!sub && method === "GET") {
        const inv = await getInvoiceForOwner(user.id, invId);
        if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        const invNoticeMap = { created: "Invoice created.", updated: "Invoice updated." };
        const invNotice = invNoticeMap[url.searchParams.get("notice")] || "";
        return applyHeaders(html(renderInvoicePage({ user, invoice: inv, baseUrl, notice: invNotice })), request);
      }
      if (sub === "edit" && method === "GET") {
        const inv = await getInvoiceForOwner(user.id, invId);
        if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        const [savedItems, clients] = await Promise.all([listSavedItems(user.id), listClients(user.id)]);
        return applyHeaders(html(renderInvoiceBuilderPage({ user, invoice: inv, savedItems, clients })), request);
      }
      if (sub === "save" && method === "POST") {
        const body = await readBody(request);
        try {
          const inv = await updateInvoice(user.id, invId, invoicePayloadFromBody(body));
          if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(redirect(`/invoices/${inv.id}?notice=updated`), request);
        } catch (err) {
          const inv = await getInvoiceForOwner(user.id, invId);
          if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          const [savedItems, clients] = await Promise.all([listSavedItems(user.id), listClients(user.id)]);
          return applyHeaders(
            html(renderInvoiceBuilderPage({ user, invoice: inv, savedItems, clients, error: err.message, submitted: submittedFormValues(body) }), 400),
            request,
          );
        }
      }
      if (sub === "delete" && method === "POST") {
        const deleted = await deleteInvoice(user.id, invId);
        if (!deleted) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        return applyHeaders(redirect("/?filter=invoices&notice=invoice_deleted"), request);
      }
      if (sub === "mark-paid" && method === "POST") {
        const inv = await setInvoiceStatus(user.id, invId, "paid");
        if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        trackServerEvent(request, { userId: user.id, eventName: "invoice_paid", path: pathname, label: `#${inv.doc_number}`, metadata: { invoiceId: inv.id, totalCents: inv.total_cents } });
        return applyHeaders(redirect(`/invoices/${inv.id}`), request);
      }
      if (sub === "mark-unpaid" && method === "POST") {
        const inv = await setInvoiceStatus(user.id, invId, "unpaid");
        if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        return applyHeaders(redirect(`/invoices/${inv.id}`), request);
      }
      if (sub === "send" && method === "POST") {
        const body = await readBody(request);
        const channel = body.channel ?? body.send_via ?? "";
        const inv = await markInvoiceSent(user.id, invId, channel);
        if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
        trackServerEvent(request, { userId: user.id, eventName: "invoice_sent", path: pathname, label: inv.sent_via || channel || "link", metadata: { invoiceId: inv.id, via: inv.sent_via || channel } });
        return applyHeaders(redirect(`/invoices/${inv.id}`), request);
      }
      if (sub === "reminded" && method === "POST") {
        try {
          const inv = await markInvoiceReminded(user.id, invId);
          if (!inv) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
          return applyHeaders(redirect("/unpaid"), request);
        } catch (err) {
          return applyHeaders(html(renderNotFoundPage({ user }), err.statusCode || 400), request);
        }
      }
    }

    function extractPaymentMethodsFromBody(body) {
      if (!body || typeof body !== "object") return undefined;
      if (Object.prototype.hasOwnProperty.call(body, "payment_methods")) {
        return body.payment_methods;
      }
      if (Object.prototype.hasOwnProperty.call(body, "payment_methods_json")) {
        return body.payment_methods_json;
      }
      if (Object.prototype.hasOwnProperty.call(body, "pm_label")) {
        const labels = submittedFormValues(body.pm_label);
        const ids = submittedFormValues(body.pm_id);
        const types = submittedFormValues(body.pm_type);
        const urls = submittedFormValues(body.pm_url);
        const qrUrls = submittedFormValues(body.pm_qr_url);
        const qrFlags = submittedFormValues(body.pm_qr_enabled);
        const notes = submittedFormValues(body.pm_instructions);
        return labels.map((label, i) => ({
          id: ids[i] || "",
          type: types[i] || "custom",
          label,
          url: urls[i] || "",
          qr_url: qrUrls[i] || "",
          qr_enabled: qrFlags[i] === "1" || qrFlags[i] === "true" || qrFlags[i] === "on",
          instructions: notes[i] || "",
          enabled: true,
        }));
      }
      return undefined;
    }

    if (pathname === "/settings/logo" && method === "POST") {
      try {
        const contentType = request.headers.get("content-type") || "";
        const raw = await readRawBody(request, 900 * 1024);
        let checked;
        if (contentType.toLowerCase().includes("multipart/form-data")) {
          checked = validateLogoBytes(extractMultipartFile(raw, contentType));
        } else {
          const params = new URLSearchParams(raw.toString("utf8"));
          if (params.get("remove") === "1") {
            await clearUserLogo(user.id);
            return applyHeaders(redirect("/settings#logo"), request);
          }
          checked = decodeLogoDataUrl(params.get("logo_data") || "");
        }
        await saveUserLogo(user.id, checked.dataUrl);
        const next = new URLSearchParams(raw.toString("utf8")).get("next") === "setup" ? "/setup?step=1" : "/settings#logo";
        return applyHeaders(redirect(next), request);
      } catch (err) {
        const status = err.statusCode || 400;
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(html(renderSettingsPage({ user, savedItems, billingReady, error: err.message || "Logo upload failed." }), status === 413 ? 400 : status), request);
      }
    }

    if (pathname === "/settings/referral-dismiss" && method === "POST") {
      if (!user) return applyHeaders(redirect("/login"), request);
      await sql("UPDATE users SET referral_prompt_dismissed = TRUE WHERE id = $1", [user.id]);
      return applyHeaders(json({ ok: true }), request);
    }

    if (pathname === "/settings") {
      if (method === "GET") {
        const savedItems = await listSavedItems(user.id);
        const billingNotice = url.searchParams.get("billing") === "success" ? "If payment completed, the plan updates in a moment." : "";
        const referralCode = await ensureReferralCode(user.id);
        return applyHeaders(html(renderSettingsPage({ user, savedItems, billingReady, message: billingNotice, referralCode })), request);
      }
      if (method === "POST") {
        const body = await readBody(request);
        try {
          const payKeys = ["pay_venmo", "pay_cashapp", "pay_paypal", "pay_zelle", "pay_links"];
          const customMethods = extractPaymentMethodsFromBody(body);
          let updated = await updateUserSettings(user.id, {
            businessName: body.business_name,
            businessPhone: body.business_phone,
            paymentInstructions: body.payment_instructions,
            timezone: body.timezone,
            esignatureDefault: body.esignature_default,
            customPaymentMethods: customMethods,
            paymentMethods:
              customMethods === undefined && payKeys.some((key) => Object.prototype.hasOwnProperty.call(body, key))
                ? {
                    pay_venmo: body.pay_venmo,
                    pay_cashapp: body.pay_cashapp,
                    pay_paypal: body.pay_paypal,
                    pay_zelle: body.pay_zelle,
                    pay_links: body.pay_links,
                  }
                : undefined,
          });
          if (
            Object.prototype.hasOwnProperty.call(body, "default_tax_percent") ||
            Object.prototype.hasOwnProperty.call(body, "default_expiry_days") ||
            Object.prototype.hasOwnProperty.call(body, "default_terms") ||
            Object.prototype.hasOwnProperty.call(body, "service_trade") ||
            Object.prototype.hasOwnProperty.call(body, "business_email")
          ) {
            updated = await updateSetupProfile(user.id, {
              businessName: body.business_name,
              businessPhone: body.business_phone,
              businessEmail: body.business_email,
              serviceTrade: body.service_trade,
              defaultTaxPercent: body.default_tax_percent,
              defaultExpiryDays: body.default_expiry_days,
              defaultTerms: body.default_terms,
              timezone: body.timezone,
            });
          }
          const savedItems = await listSavedItems(user.id);
          return applyHeaders(html(renderSettingsPage({ user: updated, savedItems, billingReady, message: "Settings saved." })), request);
        } catch (err) {
          const savedItems = await listSavedItems(user.id);
          return applyHeaders(html(renderSettingsPage({ user, savedItems, billingReady, error: err.message }), 400), request);
        }
      }
    }

    if (pathname === "/api/settings/payments") {
      if (method === "GET") {
        return applyHeaders(
          json({
            payment_instructions: user.payment_instructions,
            payment_methods: getEffectivePaymentItems(paymentMethodsFromUser(user), { includeDisabled: true }),
          }),
          request,
        );
      }
      if (method === "POST" || method === "PATCH" || method === "PUT") {
        const body = await readBody(request);
        try {
          const updated = await updatePaymentSettings(user.id, {
            paymentInstructions: body.payment_instructions,
            paymentMethods: extractPaymentMethodsFromBody(body),
          });
          return applyHeaders(
            json({
              payment_instructions: updated.payment_instructions,
              payment_methods: updated.payment_methods,
            }),
            request,
          );
        } catch (err) {
          return applyHeaders(json({ error: err.message }, 400), request);
        }
      }
    }

    if (pathname === "/settings/payments" && method === "POST") {
      const body = await readBody(request);
      try {
        const updated = await updatePaymentSettings(user.id, {
          paymentInstructions: body.payment_instructions,
          paymentMethods: extractPaymentMethodsFromBody(body) ?? [],
        });
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(
          html(renderSettingsPage({ user: updated, savedItems, billingReady, message: "Payment settings saved." })),
          request,
        );
      } catch (err) {
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(
          html(renderSettingsPage({ user, savedItems, billingReady, error: err.message }), 400),
          request,
        );
      }
    }

    if (pathname === "/api/settings/messages") {
      if (method === "GET") {
        return applyHeaders(
          json({ message_settings: user.message_settings, business_phone: user.business_phone }),
          request,
        );
      }
      if (method === "POST" || method === "PATCH" || method === "PUT") {
        const body = await readBody(request);
        try {
          const updated = await updateMessageSettings(user.id, body);
          return applyHeaders(
            json({ message_settings: updated.message_settings, business_phone: updated.business_phone }),
            request,
          );
        } catch (err) {
          return applyHeaders(json({ error: err.message }, 400), request);
        }
      }
    }

    if (pathname === "/settings/messages" && method === "POST") {
      const body = await readBody(request);
      try {
        const updated = await updateMessageSettings(user.id, body);
        const savedItems = await listSavedItems(user.id);
        const notice = body.reset ? "Message settings reset to default." : "Message settings saved.";
        return applyHeaders(
          html(renderSettingsPage({ user: updated, savedItems, billingReady, message: notice })),
          request,
        );
      } catch (err) {
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(
          html(renderSettingsPage({ user, savedItems, billingReady, error: err.message }), 400),
          request,
        );
      }
    }

    if (pathname === "/settings/recovery-code" && method === "POST") {
      const recoveryCode = await regenerateRecoveryCode(user.id);
      const savedItems = await listSavedItems(user.id);
      return applyHeaders(
        html(renderSettingsPage({ user, savedItems, billingReady, recoveryCode, message: "A new recovery code is ready. Save it now." })),
        request,
      );
    }

    if (pathname === "/settings/password" && method === "POST") {
      const body = await readBody(request);
      try {
        await changePassword(user.id, body.current_password, body.new_password);
        return applyHeaders(redirect("/login", { "set-cookie": sessionCookie("", request, 0) }), request);
      } catch (err) {
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(html(renderSettingsPage({ user, savedItems, billingReady, error: err.message }), 400), request);
      }
    }

    if (pathname === "/settings/saved-items" && method === "POST") {
      const body = await readBody(request);
      try {
        await createSavedItem(user.id, body);
        return applyHeaders(redirect("/settings"), request);
      } catch (err) {
        const savedItems = await listSavedItems(user.id);
        return applyHeaders(html(renderSettingsPage({ user, savedItems, billingReady, error: err.message }), 400), request);
      }
    }

    const delSavedMatch = pathname.match(/^\/settings\/saved-items\/(\d+)\/delete$/);
    if (delSavedMatch && method === "POST") {
      const deleted = await deleteSavedItem(user.id, Number(delSavedMatch[1]));
      if (!deleted) return applyHeaders(html(renderNotFoundPage({ user }), 404), request);
      return applyHeaders(redirect("/settings"), request);
    }

    if (pathname.startsWith("/api/") || wantsJson(request)) return applyHeaders(json({ error: "Not found." }, 404), request);
    return applyHeaders(html(user ? renderNotFoundPage({ user }) : renderErrorPage(404), 404), request);
  } catch (err) {
    const status = err.statusCode || 500;
    const message = status === 500 ? "Something went wrong." : err.message;
    if (pathname.startsWith("/api/") || wantsJson(request)) {
      return applyHeaders(json({ error: message }, status), request);
    }
    if (status === 400 || status === 403 || status === 413) {
      return applyHeaders(html(renderNotFoundPage({ customer: pathname.startsWith("/e/") || pathname.startsWith("/q/") || pathname.startsWith("/i/") }), status), request);
    }
    return applyHeaders(html(renderErrorPage(500), 500), request);
  }
}
