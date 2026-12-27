
const MAX_LOGO_BYTES = 500 * 1024;

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

export function validateLogoBytes(buf) {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf || []);
  if (buf.length === 0) throw bad("Choose a PNG, JPEG, or WebP logo.");
  if (buf.length > MAX_LOGO_BYTES) throw bad("Logo must be 500 KB or smaller.");
  const head = buf.subarray(0, 64).toString("utf8").trim().toLowerCase();
  if (head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<!doctype") || head.startsWith("<html") || head.includes("<svg")) {
    throw bad("SVG and HTML files cannot be used as a logo. Upload a PNG, JPEG, or WebP image.");
  }
  const png = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
  const jpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const webp = buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (png) return { mime: "image/png", dataUrl: "data:image/png;base64," + buf.toString("base64") };
  if (jpeg) return { mime: "image/jpeg", dataUrl: "data:image/jpeg;base64," + buf.toString("base64") };
  if (webp) return { mime: "image/webp", dataUrl: "data:image/webp;base64," + buf.toString("base64") };
  throw bad("Logo must be a PNG, JPEG, or WebP image.");
}

export function decodeLogoDataUrl(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) throw bad("Logo must be a PNG, JPEG, or WebP image.");
  const buf = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  return validateLogoBytes(buf);
}

export function extractMultipartFile(buf, contentType) {
  const boundaryMatch = String(contentType || "").match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundaryMatch) throw bad("Upload a logo file.");
  const boundary = "--" + (boundaryMatch[1] || boundaryMatch[2]).trim();
  const raw = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const parts = [];
  let start = raw.indexOf(boundary);
  while (start !== -1) {
    const next = raw.indexOf(boundary, start + boundary.length);
    if (next === -1) break;
    parts.push(raw.subarray(start + boundary.length, next));
    start = next;
  }
  for (const part of parts) {
    const split = part.indexOf("\r\n\r\n");
    if (split === -1) continue;
    const headers = part.subarray(0, split).toString("utf8");
    if (!/name="logo"/i.test(headers) && !/filename=/i.test(headers)) continue;
    let body = part.subarray(split + 4);
    if (body.length >= 2 && body[body.length - 2] === 0x0d && body[body.length - 1] === 0x0a) body = body.subarray(0, body.length - 2);
    if (body.length === 0) continue;
    return body;
  }
  throw bad("Choose a PNG, JPEG, or WebP logo.");
}

export function logoImg(dataUrl, businessName = "") {
  const src = String(dataUrl || "");
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src)) return "";
  const alt = businessName ? businessName + " logo" : "Business logo";
  return '<img class="business-logo" src="' + src + '" alt="' + alt.replace(/"/g, "&quot;") + '">';
}
