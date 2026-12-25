import { handleRequest } from "../../src/lib/handler.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function route(request) {
  return handleRequest(request);
}

export const GET = route;
export const HEAD = route;
export const POST = route;
export const PATCH = route;
export const PUT = route;
export const DELETE = route;
