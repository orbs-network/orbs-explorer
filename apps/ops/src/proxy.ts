import { NextRequest, NextResponse } from "next/server";
import { googleRedirect } from "./lib/google-redirect";
import { isPortalPath, staffLoginHref } from "./lib/login-path";
import {
  readPortalSession,
  readSessionToken,
  SESSION_COOKIE,
} from "./lib/session";
import {
  TELEGRAM_ALERTS_ENABLED,
  telegramAlertsDisabledResponse,
} from "./lib/telegram-alerts";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // The OAuth client has the Ops root registered as its redirect URI.
  if (
    pathname === "/" &&
    request.method === "POST" &&
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
      "application/x-www-form-urlencoded"
  )
    return googleRedirect(request);
  if (
    !TELEGRAM_ALERTS_ENABLED &&
    (pathname === "/api/cron/telegram-error-alerts" ||
      pathname === "/api/run-telegram-alerts")
  )
    return telegramAlertsDisabledResponse();
  if (
    pathname === "/login" ||
    pathname === "/api/auth/session" ||
    (TELEGRAM_ALERTS_ENABLED && pathname === "/api/cron/telegram-error-alerts")
  )
    return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const portal = isPortalPath(pathname);
  const user =
    portal || pathname.startsWith("/api/portal-admin/")
      ? await readPortalSession(token)
      : await readSessionToken(token);
  if (!user) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Staff sign-in required" },
        {
          status: 401,
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }
    const login = staffLoginHref(pathname + request.nextUrl.search);
    const response = NextResponse.redirect(new URL(login, request.url));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|icon.svg).*)"],
};
