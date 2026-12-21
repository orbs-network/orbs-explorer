import { NextRequest, NextResponse } from "next/server";
import { readPortalSession, SESSION_COOKIE } from "../../../../../lib/session";

const publicReads = new Set([
  "partner-registry-status",
  "perps-status",
  "perps-affiliate-analytics",
  "perps-trader-metrics",
]);
const cache = { "Cache-Control": "private, no-store" };
const error = (status: number, message: string) =>
  NextResponse.json({ error: message }, { status, headers: cache });

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ endpoint: string }> },
) {
  const user = await readPortalSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return error(401, "Sign in with your Orbs staff account.");
  const { endpoint } = await context.params;
  const admin = endpoint === "admin-requests";
  const setups = endpoint === "setups";
  const post = admin || endpoint === "payments";
  if (
    !(post
      ? req.method === "POST"
      : (setups || publicReads.has(endpoint)) && req.method === "GET")
  )
    return error(404, "Unknown operation.");
  if (
    post &&
    (req.headers.get("origin") !==
      req.nextUrl.protocol + "//" + req.headers.get("host") ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json")
  )
    return error(403, "Use the Ops admin page.");
  let target: URL;
  try {
    target = new URL(
      admin
        ? "/api/ops/admin"
        : post || setups
          ? "/api/ops/" + endpoint
          : "/api/" + endpoint,
      process.env.PARTNER_PORTAL_URL?.trim() || "https://launch.orbs.network",
    );
    if (
      target.protocol !== "https:" &&
      !(
        process.env.NODE_ENV === "development" &&
        target.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(target.hostname)
      )
    )
      throw Error();
  } catch {
    return error(503, "Partner Portal URL is not configured correctly.");
  }
  try {
    if (!setups && endpoint !== "payments") target.search = req.nextUrl.search;
    const headers = new Headers();
    let body: string | undefined;
    if (post || setups) {
      const token = process.env.PARTNER_PORTAL_ADMIN_TOKEN;
      if (!token || token.length < 32)
        return error(503, "Portal admin access is not configured in Ops.");
      headers.set("Authorization", "Bearer " + token);
      headers.set("X-Ops-Staff-Email", user.email);
    }
    if (post) {
      body = await req.text();
      if (Buffer.byteLength(body) > 8192)
        return error(413, "Request too large.");
      if (endpoint === "payments") {
        let address: unknown;
        try {
          address = JSON.parse(body)?.address;
        } catch {
          return error(400, "Invalid wallet address.");
        }
        if (
          typeof address !== "string" ||
          !/^0x[0-9a-fA-F]{40}$/.test(address) ||
          /^0x0{40}$/.test(address)
        )
          return error(400, "Invalid wallet address.");
        body = JSON.stringify({ address });
      }
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(target, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(45000)]),
    });
    if ((setups || endpoint === "payments") && !response.ok) {
      const status = [400, 403, 429, 502, 503, 504].includes(response.status)
        ? response.status
        : 502;
      return error(
        status,
        response.status === 401
          ? "Partner Portal could not authenticate Ops."
          : "Partner Portal request failed.",
      );
    }
    if (
      post &&
      response.status === 404 &&
      !response.headers.get("content-type")?.includes("application/json")
    )
      return error(502, "Portal admin endpoint was not found.");
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw Error();
    if (response.status === 401)
      return error(502, "Partner Portal could not authenticate Ops.");
    return new Response(response.body, {
      status: response.status,
      headers: { ...cache, "Content-Type": "application/json" },
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError")
      return error(504, "Partner Portal timed out.");
    return error(503, "Partner Portal is unavailable. Try again.");
  }
}
async function forward(
  req: NextRequest,
  context: Parameters<typeof proxyRequest>[1],
) {
  const reference = crypto.randomUUID();
  const start = performance.now();
  const response = await proxyRequest(req, context);
  response.headers.set("X-Request-Id", reference);
  console.info("Portal admin request", {
    reference,
    endpoint: (await context.params).endpoint,
    status: response.status,
    durationMs: Math.round(performance.now() - start),
  });
  return response;
}
export { forward as GET, forward as POST };
