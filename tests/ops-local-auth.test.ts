import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../apps/ops/src/proxy";
import { staffReturnPath } from "../apps/ops/src/lib/login-path";
import { createSession, SESSION_COOKIE } from "../apps/ops/src/lib/session";

test("Ops requires a signed staff session on localhost and deployed hosts", async (t) => {
  const settings = {
    OPS_REQUIRE_GOOGLE_AUTH: "false",
    OPS_LOCAL_AUTH_BYPASS: "true",
    OPS_GOOGLE_DOMAIN: "orbs.com",
    OPS_SESSION_SECRET: "test-only-session-key-with-at-least-32-bytes",
  };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const token = await createSession({
    id: "qa",
    email: "qa@orbs.com",
    name: "Staff",
  });
  for (const origin of ["http://localhost:3004", "https://ops.example.com"]) {
    const request = (path: string, session?: string) =>
      proxy(
        new NextRequest(origin + path, {
          headers: session ? { cookie: SESSION_COOKIE + "=" + session } : {},
        }),
      );
    for (const path of [
      "/",
      "/spot",
      "/perps",
      "/orders?range=7",
      "/partner-portal",
      "/partner-portal/deposits",
      "/partner-portal/payments",
    ]) {
      const denied = await request(path);
      assert.equal(denied.status, 307);
      const login = new URL(denied.headers.get("location")!, origin);
      assert.equal(login.pathname, "/login");
      assert.equal(login.searchParams.get("returnTo"), path);
      assert.equal((await request(path, token)).status, 200);
    }
    for (const path of [
      "/api/tokens",
      "/api/legacy-twap",
      "/api/portal-admin/admin-requests",
      "/api/portal-admin/payments",
      "/api/portal-admin/setups",
    ]) {
      assert.equal((await request(path)).status, 401);
      assert.equal((await request(path, "invalid")).status, 401);
      assert.equal((await request(path, token)).status, 200);
    }
    for (const path of ["/login", "/api/auth/session"])
      assert.equal((await request(path)).status, 200);
  }
});

test("Google sign-in resumes internal page links", () => {
  assert.equal(staffReturnPath("/orders?range=7"), "/orders?range=7");
  for (const value of [
    undefined,
    ["invalid"],
    "https://example.com",
    "//example.com",
    "/login",
    "/api/tokens",
    "/..//example.com",
  ]) {
    assert.equal(staffReturnPath(value), "/");
  }
});
