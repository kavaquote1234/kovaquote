import { CLIENT_IP_HEADER } from "../../src/lib/config.js";
import { handleRequest } from "../../src/lib/handler.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function sanitizeExternalRequest(request) {
  if (!request.headers.has(CLIENT_IP_HEADER)) return request;
  const headers = new Headers(request.headers);
  headers.delete(CLIENT_IP_HEADER);
  return new Request(request, { headers });
}

async function route(request) {
  return handleRequest(sanitizeExternalRequest(request), { compress: false });
}

export const GET = route;
export const HEAD = route;
export const POST = route;
export const PATCH = route;
export const PUT = route;
export const DELETE = route;
