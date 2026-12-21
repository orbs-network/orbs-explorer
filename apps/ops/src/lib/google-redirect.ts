import { NextRequest, NextResponse } from "next/server";
import { isAuthConfigured } from "./auth-config";
import { verifyGoogleCredential } from "./google-auth";
import { staffLoginHref, staffReturnPath } from "./login-path";
import { createSession, SESSION_COOKIE, SESSION_SECONDS } from "./session";

export async function googleRedirect(
  request: NextRequest,
  verify = verifyGoogleCredential,
) {
  const destination = staffReturnPath(request.cookies.get("ops_return")?.value);
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url), 303);
    response.headers.set("Cache-Control", "private, no-store");
    response.cookies.delete("ops_return");
    return response;
  };
  const failed = () => redirect(staffLoginHref(destination) + "&error=google");
  if (
    !isAuthConfigured() ||
    Number(request.headers.get("content-length")) > 32768
  )
    return failed();
  try {
    const form = await request.formData();
    // Google Identity Services sends the same random token in the form and cookie.
    const csrf = request.cookies.get("g_csrf_token")?.value;
    const credential = form.get("credential");
    if (
      !csrf ||
      csrf !== form.get("g_csrf_token") ||
      typeof credential !== "string" ||
      !credential ||
      credential.length > 16384
    )
      return failed();
    const user = await verify(credential);
    const response = redirect(destination);
    response.cookies.set(SESSION_COOKIE, await createSession(user), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_SECONDS,
    });
    return response;
  } catch {
    return failed();
  }
}
