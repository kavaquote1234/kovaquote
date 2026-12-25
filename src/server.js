import http from "node:http";
import { APP_NAME, CLIENT_IP_HEADER } from "./lib/config.js";
import { handleRequest } from "./lib/handler.js";
import { normalizeClientIp } from "./lib/http.js";

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";

function toWebRequest(req, bodyBuffer) {
  const host = `${HOST}:${PORT}`;
  const url = `http://${host}${req.url || "/"}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
    else headers.set(key, value);
  }
  headers.delete(CLIENT_IP_HEADER);
  headers.delete("x-forwarded-for");
  const ip = normalizeClientIp(req.socket?.remoteAddress);
  if (ip) headers.set(CLIENT_IP_HEADER, ip);
  const method = req.method || "GET";
  const init = { method, headers };
  if (method !== "GET" && method !== "HEAD") {
    init.body = bodyBuffer;
    init.duplex = "half";
  }
  return new Request(url, init);
}

async function readNodeBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

const server = http.createServer(async (req, res) => {
  try {
    const bodyBuffer = req.method === "GET" || req.method === "HEAD" ? undefined : await readNodeBody(req);
    const request = toWebRequest(req, bodyBuffer);
    const response = await handleRequest(request);
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") res.appendHeader("Set-Cookie", value);
      else res.setHeader(key, value);
    });
    const buf = Buffer.from(await response.arrayBuffer());
    res.end(buf);
  } catch {
    res.statusCode = 500;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Internal server error.");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`${APP_NAME} running at http://${HOST}:${PORT}`);
});
