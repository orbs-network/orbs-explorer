import { setupFees } from "../apps/ops/src/features/portal-admin/features/admin/setup-fees";
import { registrationJson } from "../apps/ops/src/features/portal-admin/features/admin/admin-workspace";
import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { createSession, SESSION_COOKIE } from "../apps/ops/src/lib/session";
import {
  GET,
  POST,
} from "../apps/ops/src/app/(staff)/api/portal-admin/[endpoint]/route";
import {
  feeLabel,
  setupDirectory,
  type Setup,
} from "../apps/ops/src/features/portal-admin/features/admin/setups";
import {
  listSetups,
  checkPayments,
  WorkspaceError,
} from "../apps/ops/src/features/portal-admin/features/admin/workspace-request";

const address = "0x" + "1".repeat(40);
const setup: Setup = {
  id: "spot-example",
  appName: "Example",
  dexId: "dex1",
  product: "spot",
  status: "pending",
  feeWallet: address,
  feeTenthsBps: 40,
  chainIds: [42161],
  createdAt: "2026-12-20T12:00:00.000Z",
  type: "api",
  pullRequest: 123,
  dexUrl: null,
};
const signal = new AbortController().signal;

test("setup directory handles all approval states, numeric fees and contextual counts", () => {
  const rows: Setup[] = [
    setup,
    { ...setup, id: "spot-old", status: "cancelled", feeTenthsBps: 5 },
    {
      ...setup,
      id: "perps-example",
      product: "perps",
      status: "approved",
      feeTenthsBps: 101,
      chainIds: [999999],
    },
  ];
  const all = setupDirectory(rows, "", "all", "all", "feeTenthsBps", false);
  assert.deepEqual(all.rows.map(feeLabel), ["0.5 bps", "4 bps", "10.1 bps"]);
  assert.deepEqual(all.counts, {
    pending: 1,
    approved: 1,
    cancelled: 1,
    spot: 2,
    perps: 1,
  });
  assert.equal(all.rows[2].networks, "Chain 999999");
  const filtered = setupDirectory(
    rows,
    "ArbITRum dex1",
    "spot",
    "cancelled",
    "appName",
    true,
  );
  assert.deepEqual(
    filtered.rows.map((r) => r.id),
    ["spot-old"],
  );
  assert.equal(filtered.counts.pending, 1);
  assert.equal(filtered.counts.perps, 0);
  assert.equal(
    setupDirectory(rows, address, "perps", "pending", "createdAt", true).rows
      .length,
    0,
  );
});

test("browser fetches one full setup list and only checks payments when requested", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ setups: [setup] }),
  );
  assert.deepEqual(await listSetups(signal), [setup]);
  assert.equal(mock.mock.callCount(), 1);
  const [path, options] = mock.mock.calls[0].arguments;
  assert.equal(path, "/api/portal-admin/setups");
  assert.equal(options.method, "GET");
  const success = {
    status: "success",
    payment: {
      hash: "0x" + "a".repeat(64),
      block: "123456789",
      amount: "0.1",
      receipt: { logs: [{ address }] },
    },
  };
  for (const status of ["pending", "missing", "unavailable"]) {
    const data = { spot: { status }, perps: success };
    mock.mock.mockImplementationOnce(async () => Response.json(data));
    assert.deepEqual(await checkPayments(address, signal), data);
  }
  const [pay, init] = mock.mock.calls[1].arguments;
  assert.equal(pay, "/api/portal-admin/payments");
  assert.equal(init.method, "POST");
  assert.deepEqual(JSON.parse(init.body), { address });
  assert.deepEqual(init.headers, { "Content-Type": "application/json" });
  mock.mock.mockImplementationOnce(async () =>
    Response.json({ spot: success, perps: { status: "success" } }),
  );
  assert.deepEqual(await checkPayments(address, signal), {
    spot: success,
    perps: { status: "unavailable" },
  });
});

test("payment request errors preserve status without exposing upstream details", async (t) => {
  const mock = t.mock.method(globalThis, "fetch");
  for (const [status, message] of [
    [400, /valid/],
    [401, /session expired/],
    [403, /Access denied/],
    [429, /minute/],
    [502, /unavailable/],
    [503, /unavailable/],
    [504, /timed out/],
  ] as const) {
    mock.mock.mockImplementationOnce(async () =>
      Response.json({ error: "private" }, { status }),
    );
    await assert.rejects(
      checkPayments(address, signal),
      (e: unknown) =>
        e instanceof WorkspaceError &&
        e.status === status &&
        message.test(e.message) &&
        !e.message.includes("private"),
    );
  }
});

test("Ops proxy derives identity from a signed session and forwards only the lookup address", async (t) => {
  const env = {
    OPS_GOOGLE_DOMAIN: "orbs.com",
    OPS_SESSION_SECRET: "test-session-secret".repeat(3),
    PARTNER_PORTAL_URL: "https://portal.example.org",
    PARTNER_PORTAL_ADMIN_TOKEN: "test-admin-secret".repeat(3),
  };
  for (const [key, value] of Object.entries(env)) {
    const before = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (before === undefined) delete process.env[key];
      else process.env[key] = before;
    });
  }
  const email = "tester@orbs.com";
  const session = await createSession({ id: "tester", email, name: "Staff" });
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ setups: [] }),
  );
  function call(
    endpoint: string,
    method: string,
    token = session,
    origin = "https://ops.example.org",
    wallet = address,
    signal?: AbortSignal,
  ) {
    const request = new NextRequest(
      "https://ops.example.org/api/portal-admin/" + endpoint + "?page=9",
      {
        method,
        signal,
        headers: {
          host: "ops.example.org",
          origin,
          "content-type": "application/json",
          authorization: "spoof",
          "X-Ops-Staff-Email": "spoof@orbs.com",
          cookie: SESSION_COOKIE + "=" + token,
        },
        body:
          method === "POST"
            ? JSON.stringify({ address: wallet, extra: true })
            : undefined,
      },
    );
    return (method === "GET" ? GET : POST)(request, {
      params: Promise.resolve({ endpoint }),
    });
  }
  assert.equal((await call("setups", "GET", "invalid")).status, 401);
  assert.equal(
    (await call("payments", "POST", session, "https://other.example.org"))
      .status,
    403,
  );
  assert.equal(
    (await call("payments", "POST", session, undefined, "invalid")).status,
    400,
  );
  assert.equal((await call("payments", "GET")).status, 404);
  assert.equal((await call("setups", "POST")).status, 404);
  assert.equal(mock.mock.callCount(), 0);
  for (const [endpoint, method] of [
    ["setups", "GET"],
    ["payments", "POST"],
  ]) {
    const response = await call(endpoint, method);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control")!, /no-store/);
    assert.ok(
      !(await response.text()).includes(env.PARTNER_PORTAL_ADMIN_TOKEN),
    );
    const [url, init] = mock.mock.calls.at(-1)!.arguments;
    assert.equal(String(url), env.PARTNER_PORTAL_URL + "/api/ops/" + endpoint);
    assert.equal(init.method, method);
    assert.equal(
      init.headers.get("Authorization"),
      "Bearer " + env.PARTNER_PORTAL_ADMIN_TOKEN,
    );
    assert.equal(init.headers.get("X-Ops-Staff-Email"), email);
    assert.equal(
      init.body,
      method === "GET" ? undefined : JSON.stringify({ address }),
    );
  }
  const controller = new AbortController();
  mock.mock.mockImplementationOnce(async () => {
    controller.abort();
    return Response.json({});
  });
  await call(
    "payments",
    "POST",
    session,
    undefined,
    address,
    controller.signal,
  );
  assert.equal(mock.mock.calls.at(-1)!.arguments[1].signal.aborted, true);
  mock.mock.mockImplementationOnce(
    async () => new Response("secret", { status: 429 }),
  );
  const limited = await call("payments", "POST");
  assert.equal(limited.status, 429);
  assert.doesNotMatch(await limited.text(), /secret/);

  for (const value of [undefined, "", "  "]) {
    if (value === undefined) delete process.env.PARTNER_PORTAL_URL;
    else process.env.PARTNER_PORTAL_URL = value;
    assert.equal((await call("setups", "GET")).status, 200);
    assert.equal(
      String(mock.mock.calls.at(-1)!.arguments[0]),
      "https://launch.orbs.network/api/ops/setups",
    );
  }
  process.env.PARTNER_PORTAL_URL = "invalid";
  const before = mock.mock.callCount();
  assert.equal((await call("setups", "GET")).status, 503);
  assert.equal(mock.mock.callCount(), before);
});

test("registration copy preserves the signed values and excludes other workspace data", () => {
  const registration = {
    signature: "0x" + "ab".repeat(65),
    timestamp: 1798035985759,
    feeTenthsBps: 40,
    code: "SP-example",
    partnerId: "global",
    user: address,
    extra: "excluded",
  };
  const json = registrationJson(registration);
  assert.equal(
    json,
    `{"user":"${address}","partnerId":"global","code":"SP-example","feeTenthsBps":40,"timestamp":1798035985759,"signature":"${registration.signature}"}`,
  );
  assert.deepEqual(
    JSON.parse(registrationJson(registration, 2)),
    JSON.parse(json),
  );
});

test("directory fees distinguish zero, unavailable and reported execution fees", async (t) => {
  const hash = "0x" + "a".repeat(64);
  let price: string | undefined = "$0.29";
  let perps: number | null = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/api/portal-admin/admin-requests") {
        assert.deepEqual(JSON.parse(String(init?.body)), {
          action: "totals",
          id: "perps-example",
        });
        return Response.json({ fees: perps });
      }
      const url = new URL(String(input));
      if (url.pathname === "/status")
        return Response.json({
          chains: [
            { chainId: 42161, exchanges: [{ name: "Launch", address }] },
          ],
        });
      const chunk = {
        index: 0,
        settled: true,
        status: "success",
        txHash: hash,
        displayOnlyFee: price,
      };
      return Response.json({
        orders: [
          {
            hash,
            exchangeAdapter: address,
            order: {
              witness: { chainId: 42161, exchange: { adapter: address } },
            },
            timestamp: new Date(1000).toISOString(),
            metadata: {
              status: "completed",
              platformId: setup.dexId,
              chunks: [chunk, chunk],
            },
          },
        ],
      });
    },
  );
  assert.equal(await setupFees(setup, signal), 0.29);
  price = undefined;
  assert.equal(await setupFees(setup, signal), null);
  const row = { ...setup, product: "perps" as const, id: "perps-example" };
  assert.equal(await setupFees(row, signal), 0);
  perps = null;
  assert.equal(await setupFees(row, signal), null);
});
