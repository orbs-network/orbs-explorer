import { cache } from "react";
import { staffLoginHref } from "./login-path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { readPortalSession, readSessionToken, SESSION_COOKIE } from "./session";

export const getPortalUser = cache(async () =>
  readPortalSession((await cookies()).get(SESSION_COOKIE)?.value),
);

export async function requirePortalUser() {
  const user = await getPortalUser();
  if (!user) redirect(staffLoginHref("/partner-portal"));
  return user;
}

export const getStaffUser = cache(async () =>
  readSessionToken((await cookies()).get(SESSION_COOKIE)?.value),
);

export async function requireStaffUser() {
  const user = await getStaffUser();
  if (!user) redirect("/login");
  return user;
}

export async function authorizeApi(): Promise<NextResponse | null> {
  return (await getStaffUser())
    ? null
    : NextResponse.json(
        { error: "Staff sign-in required" },
        { status: 401, headers: { "Cache-Control": "private, no-store" } },
      );
}

export function isSameOrigin(request: Request): boolean {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  return request.headers.get("origin") === url.protocol + "//" + host;
}
