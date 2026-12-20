import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { proxy } from "../apps/ops/src/proxy";
import { staffReturnPath } from "../apps/ops/src/lib/login-path";
import { createSession, SESSION_COOKIE } from "../apps/ops/src/lib/session";
import { getLocalDevelopmentUser } from "../apps/ops/src/lib/local-auth";
import {
  AUTH_DISABLED_USER_ID,
  getAuthBypassUser,
} from "../apps/ops/src/lib/auth-bypass";

test("local auth bypass works only with the flag in development on loopback hosts", async (t) => {
  const names = [
    "NODE_ENV",
    "VERCEL",
    "OPS_LOCAL_AUTH_BYPASS",
    "OPS_REQUIRE_GOOGLE_AUTH",
  ] as const;
  const previous = Object.fromEntries(
    names.map((name) => [name, process.env[name]]),
  );
  t.after(() => {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });
  process.env.NODE_ENV = "development";
  process.env.OPS_REQUIRE_GOOGLE_AUTH = "true";
  process.env.OPS_LOCAL_AUTH_BYPASS = "true";
  delete process.env.VERCEL;
  for (const host of ["localhost:3004", "127.0.0.1:3004", "[::1]:3004"])
    assert.equal(getLocalDevelopmentUser(host)?.name, "Local development");
  for (const host of [
    null,
    "ops.example.com",
    "localhost.attacker.example",
    "192.168.1.2:3004",
    "invalid host",
  ])
    assert.equal(getLocalDevelopmentUser(host), null);
  const localLogin = await proxy(
    new NextRequest("http://localhost:3004/login", {
      headers: { host: "localhost:3004" },
    }),
  );
  assert.equal(localLogin.status, 307);
  assert.equal(localLogin.headers.get("location"), "http://localhost:3004/");
  process.env.NODE_ENV = "production";
  assert.equal(getLocalDevelopmentUser("localhost:3004"), null);
  const productionPage = await proxy(
    new NextRequest("http://localhost:3004/", {
      headers: { host: "localhost:3004" },
    }),
  );
  assert.equal(productionPage.status, 307);
  assert.equal(
    productionPage.headers.get("location"),
    "http://localhost:3004/login",
  );
  process.env.NODE_ENV = "development";
  process.env.VERCEL = "1";
  assert.equal(getLocalDevelopmentUser("localhost:3004"), null);
  delete process.env.VERCEL;
  process.env.OPS_LOCAL_AUTH_BYPASS = "false";
  assert.equal(getLocalDevelopmentUser("localhost:3004"), null);
});

test("temporary auth disable allows deployed pages and APIs and can restore the gate", async (t) => {
  const names = ["NODE_ENV", "VERCEL", "OPS_REQUIRE_GOOGLE_AUTH"] as const;
  const previous = Object.fromEntries(
    names.map((name) => [name, process.env[name]]),
  );
  t.after(() => {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });
  process.env.NODE_ENV = "production";
  process.env.VERCEL = "1";

  for (const setting of [undefined, "false", "true"]) {
    if (setting === undefined) delete process.env.OPS_REQUIRE_GOOGLE_AUTH;
    else process.env.OPS_REQUIRE_GOOGLE_AUTH = setting;
    const authRequired = setting === "true";
    assert.equal(
      getAuthBypassUser("ops.example.com")?.id,
      authRequired ? undefined : AUTH_DISABLED_USER_ID,
    );
    for (const path of ["/orders", "/api/tokens"]) {
      const response = await proxy(
        new NextRequest(`https://ops.example.com${path}`, {
          headers: { host: "ops.example.com" },
        }),
      );
      assert.equal(
        response.status,
        authRequired ? (path.startsWith("/api/") ? 401 : 307) : 200,
      );
      if (!authRequired)
        assert.equal(
          response.headers.get("Cache-Control"),
          "private, no-store",
        );
    }
    const login = await proxy(
      new NextRequest("https://ops.example.com/login", {
        headers: { host: "ops.example.com" },
      }),
    );
    assert.equal(login.status, authRequired ? 200 : 307);
    if (!authRequired)
      assert.equal(login.headers.get("location"), "https://ops.example.com/");
  }
});

test("Partner Portal requires a signed staff session on localhost and deployed hosts", async (t) => {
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
    for (const path of ["/partner-portal", "/partner-portal/payments"]) {
      const denied = await request(path);
      assert.equal(denied.status, 307);
      const login = new URL(denied.headers.get("location")!, origin);
      assert.equal(login.pathname, "/login");
      assert.equal(login.searchParams.get("returnTo"), path);
      assert.equal((await request(path, token)).status, 200);
    }
    for (const path of [
      "/api/portal-admin/payments",
      "/api/portal-admin/setups",
    ]) {
      assert.equal((await request(path)).status, 401);
      assert.equal((await request(path, "invalid")).status, 401);
      assert.equal((await request(path, token)).status, 200);
    }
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
