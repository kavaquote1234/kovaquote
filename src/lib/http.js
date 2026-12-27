import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import {
  CLIENT_IP_HEADER,
  MAX_BODY_BYTES,
  SESSION_COOKIE_NAME,
  SESSION_TTL_DAYS,
  isHostedProduction,
} from "./config.js";
import { parseCookies } from "./security.js";

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function html(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function redirect(location, extraHeaders = {}) {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store", ...extraHeaders },
  });
}

export function isHttpsRequest(request) {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim().toLowerCase() === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function securityHeaders(request) {
  const headers = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "cross-origin-opener-policy": "same-origin",
    "x-dns-prefetch-control": "off",
    "content-security-policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; script-src 'self'; form-action 'self' https://checkout.stripe.com https://billing.stripe.com; frame-ancestors 'none'; base-uri 'self'",
  };
  if (isHttpsRequest(request)) {
    headers["strict-transport-security"] = "max-age=31536000; includeSubDomains";
  }
  return headers;
}

export function applyHeaders(response, request) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(securityHeaders(request))) {
    if (!headers.has(key)) headers.set(key, value);
  }
  const body = request.method === "HEAD" ? null : response.body;
  return new Response(body, { status: response.status, headers });
}

export function sessionCookie(token, request, maxAgeSeconds = SESSION_TTL_DAYS * 86400) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(request) || isHostedProduction()) parts.push("Secure");
  return parts.join("; ");
}

export function readSessionToken(request) {
  const cookies = parseCookies(request.headers.get("cookie") || "");
  return cookies[SESSION_COOKIE_NAME] || "";
}

export function normalizeClientIp(value) {
  let ip = String(value || "").trim().toLowerCase();
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  if (!ip || ip.length > 64) return "";
  if (!/^[0-9a-f:.]+$/.test(ip)) return "";
  return ip;
}

export function clientIp(request) {
  const pinned = normalizeClientIp(request.headers.get(CLIENT_IP_HEADER));
  if (pinned) return pinned;
  const trustProxy = process.env.TRUST_PROXY === "1" || isHostedProduction();
  if (!trustProxy) return "";
  // Behind Render / Cloudflare edge, prefer true-client-ip / cf-connecting-ip when present,
  // falling back to the client entry of x-forwarded-for.
  const edgeIp =
    normalizeClientIp(request.headers.get("true-client-ip")) ||
    normalizeClientIp(request.headers.get("cf-connecting-ip"));
  if (edgeIp) return edgeIp;
  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) return "";
  return normalizeClientIp(forwarded.split(",")[0]);
}

export function clientKey(request, email = "") {
  const ip = clientIp(request);
  if (!ip) return "";
  return `${ip}|${String(email || "").toLowerCase()}`;
}

export function emailDelayKey(email = "") {
  const clean = String(email || "").toLowerCase();
  return clean ? `delay:${clean}` : "";
}

export function sleep(ms) {
  if (!ms) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function wantsJson(request) {
  const accept = request.headers.get("accept") || "";
  const contentType = request.headers.get("content-type") || "";
  return accept.includes("application/json") || contentType.includes("application/json");
}

function allowedRequestHosts(request) {
  const allowedHosts = new Set();
  try {
    allowedHosts.add(new URL(request.url).host);
  } catch {
    // Ignore an unreadable request URL and fall through to Host.
  }
  const hostHeader = request.headers.get("host");
  if (hostHeader) allowedHosts.add(hostHeader);
  const configured = (process.env.PUBLIC_BASE_URL || "").trim();
  if (configured) {
    try {
      allowedHosts.add(new URL(configured).host);
    } catch {
      // Ignore an unreadable PUBLIC_BASE_URL.
    }
  }
  return allowedHosts;
}

export function assertSafeWrite(request) {
  if (request.method === "GET" || request.method === "HEAD") return;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    const err = new Error("This request was blocked.");
    err.statusCode = 403;
    throw err;
  }
  // Published hosting rewrites Host to the provider address, while the browser
  // Origin stays the app's public address. Same-origin fetches are already
  // attested by Sec-Fetch-Site, so do not compare those two hosts.
  if (site === "same-origin" || site === "none") return;
  const origin = request.headers.get("origin");
  // Chrome sends Origin: null on form posts when Referrer-Policy is no-referrer.
  // Treat that as unknown and rely on Sec-Fetch-Site, which browsers still send.
  if (origin && origin !== "null") {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = "";
    }
    const allowedHosts = allowedRequestHosts(request);
    if (!originHost || !allowedHosts.has(originHost)) {
      const err = new Error("This request was blocked.");
      err.statusCode = 403;
      throw err;
    }
    return;
  }
  // Fallback for older clients without Sec-Fetch-Site or Origin: validate Referer if present.
  const referer = request.headers.get("referer");
  if (referer) {
    let refHost = "";
    try {
      refHost = new URL(referer).host;
    } catch {
      refHost = "";
    }
    const allowedHosts = allowedRequestHosts(request);
    if (!refHost || !allowedHosts.has(refHost)) {
      const err = new Error("This request was blocked.");
      err.statusCode = 403;
      throw err;
    }
  }
}

export async function readRawBody(request, maxBytes = MAX_BODY_BYTES) {
  const declaredLen = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    const err = new Error("Request body too large.");
    err.statusCode = 413;
    throw err;
  }
  if (!request.body || typeof request.body.getReader !== "function") {
    const buf = Buffer.from(await request.arrayBuffer());
    if (buf.length > maxBytes) {
      const err = new Error("Request body too large.");
      err.statusCode = 413;
      throw err;
    }
    return buf;
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      total += chunk.length;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        const err = new Error("Request body too large.");
        err.statusCode = 413;
        throw err;
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

export async function readBody(request) {
  const buf = await readRawBody(request);
  const raw = buf.toString("utf8");
  const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (contentType === "application/json") {
    if (!raw.trim()) return {};
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const err = new Error("Invalid JSON body.");
      err.statusCode = 400;
      throw err;
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      const err = new Error("Request body must be a JSON object.");
      err.statusCode = 400;
      throw err;
    }
    return parsed;
  }
  const params = new URLSearchParams(raw);
  const obj = Object.create(null);
  for (const [k, v] of params.entries()) {
    if (k in obj) {
      if (Array.isArray(obj[k])) obj[k].push(v);
      else obj[k] = [obj[k], v];
    } else {
      obj[k] = v;
    }
  }
  return obj;
}

export function extractFormItems(body) {
  if (Array.isArray(body.items)) return body.items;
  const toArr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const descs = toArr(body.item_description);
  const qtys = toArr(body.item_qty);
  const units = toArr(body.item_unit);
  const prices = toArr(body.item_price);
  const count = Math.max(descs.length, qtys.length, units.length, prices.length);
  const items = [];
  for (let i = 0; i < count; i++) {
    items.push({
      description: descs[i] ?? "",
      qty: qtys[i] ?? "1",
      unit: units[i] ?? "",
      price: prices[i] ?? "",
    });
  }
  return items;
}

export function submittedFormValues(body) {
  const str = (v) => {
    if (v === undefined || v === null) return "";
    if (Array.isArray(v)) return str(v[0]);
    if (typeof v === "string" || typeof v === "number") return String(v);
    return "";
  };
  return {
    customer_name: str(body.customer_name),
    customer_contact: str(body.customer_phone !== undefined ? body.customer_phone : body.customer_contact),
    customer_email: str(body.customer_email),
    job_site: str(body.job_site),
    send_via: str(body.send_via),
    job_title: str(body.job_title),
    not_included: str(body.not_included),
    valid_until: str(body.valid_until),
    tax_percent: str(body.tax_percent),
    deposit: str(body.deposit),
    esignature_enabled: body.esignature_enabled,
    items: extractFormItems(body).map((it) => ({
      description: str(it.description),
      qty: str(it.qty),
      unit: str(it.unit),
      price: str(it.price),
    })),
  };
}


const COMPRESSIBLE_RE = /^(?:text\/|application\/(?:javascript|json|xml|manifest\+json)|image\/svg\+xml)/i;
const MIN_COMPRESS_BYTES = 1024;

export async function maybeCompressResponse(response, request) {
  if (!response || request.method === "HEAD") return response;
  if (response.status === 204 || response.status === 304 || (response.status >= 300 && response.status < 400)) {
    return response;
  }
  if (response.headers.has("content-encoding")) return response;
  const contentType = response.headers.get("content-type") || "";
  if (!COMPRESSIBLE_RE.test(contentType)) return response;
  const ae = (request.headers.get("accept-encoding") || "").toLowerCase();
  const useBr = ae.includes("br");
  const useGzip = !useBr && ae.includes("gzip");
  if (!useBr && !useGzip) return response;

  const raw = Buffer.from(await response.arrayBuffer());
  if (raw.length < MIN_COMPRESS_BYTES) {
    return new Response(raw, { status: response.status, headers: response.headers });
  }
  const compressed = useBr
    ? brotliCompressSync(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } })
    : gzipSync(raw, { level: 6 });
  if (compressed.length >= raw.length) {
    return new Response(raw, { status: response.status, headers: response.headers });
  }
  const headers = new Headers(response.headers);
  headers.set("content-encoding", useBr ? "br" : "gzip");
  headers.set("content-length", String(compressed.length));
  const existingVary = headers.get("vary");
  if (!existingVary) headers.set("vary", "Accept-Encoding");
  else if (!existingVary.toLowerCase().includes("accept-encoding")) headers.set("vary", `${existingVary}, Accept-Encoding`);
  return new Response(compressed, { status: response.status, headers });
}
