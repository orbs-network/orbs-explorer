import { requestStaffSession } from "../apps/ops/src/lib/staff-session-request";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { GET as versions } from "../apps/ops/src/app/(staff)/api/adapter-versions/route";
import { POST as tokens } from "../packages/domain/src/server/tokens";
import { getPortalAnalytics } from "../apps/ops/src/lib/partner-portal-analytics";
import { portalFilters } from "../apps/ops/src/lib/portal-filters";
import { loadPerpsSnapshots } from "../apps/ops/src/lib/perps-snapshots";
import {
  checkPayments,
  listSetups,
} from "../apps/ops/src/features/portal-admin/features/admin/workspace-request";

const address = "0x" + "1".repeat(40);

// Abort only once the request has reached the transport.
function observeFetch(t: TestContext) {
  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, "fetch", (_input: unknown, init?: RequestInit) => {
    const signal = init?.signal;
    assert.ok(signal);
    signals.push(signal);
    markStarted();
    return new Promise<Response>((_, reject) => {
      signal.throwIfAborted();
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
    });
  });
  return { started, signals };
}

test("cancelling a Portal render stops all three parallel analytics searches", async (t) => {
  const { signals } = observeFetch(t);
  const controller = new AbortController();
  const result = getPortalAnalytics(portalFilters({}), controller.signal);
  assert.equal(signals.length, 3);
  controller.abort();
  assert.ok(signals.every((s) => s.aborted));
  await assert.rejects(result, { name: "AbortError" });
});

test("cancelled dashboard requests stop Perps and Partner Portal reads", async (t) => {
  const { signals } = observeFetch(t);
  const controller = new AbortController();
  const requests = [
    loadPerpsSnapshots(controller.signal),
    listSetups(controller.signal),
    checkPayments(address, controller.signal),
  ];
  assert.equal(signals.length, 3);
  controller.abort();
  assert.ok(signals.every((s) => s.aborted));
  await Promise.all(
    requests.map((request) => assert.rejects(request, { name: "AbortError" })),
  );
});

test("adapter version proxy forwards cancellation to the log search", async (t) => {
  const { signals } = observeFetch(t);
  const controller = new AbortController();
  const result = versions(
    new Request(
      "https://ops.example.org/api/adapter-versions?adapter=" + address,
      { signal: controller.signal },
    ),
  );
  assert.equal(signals.length, 1);
  controller.abort();
  assert.equal(signals[0].aborted, true);
  await result;
});

test(
  "cancelling a token batch aborts the RPC and skips fallback network requests",
  { timeout: 5000 },
  async (t) => {
    const { started, signals } = observeFetch(t);
    const controller = new AbortController();
    const result = tokens(
      new Request("https://ops.example.org/api/tokens", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({ chainId: 1, addresses: [address] }),
      }),
    );
    await started;
    controller.abort();
    assert.equal(signals[0].aborted, true);
    await assert.rejects(result, { name: "AbortError" });
    assert.equal(signals.length, 1);
  },
);

test("session mutations stop in flight and do not start after cancellation", async (t) => {
  const { signals } = observeFetch(t);
  const controller = new AbortController();
  const login = requestStaffSession(
    "POST",
    controller.signal,
    "test-credential",
  );
  const logout = requestStaffSession("DELETE", controller.signal);
  controller.abort();
  await Promise.all(
    [login, logout, requestStaffSession("DELETE", controller.signal)].map((p) =>
      assert.rejects(p, { name: "AbortError" }),
    ),
  );
  assert.equal(signals.length, 2);
  assert.ok(signals.every((signal) => signal.aborted));
});

test("session mutations send credentials only on sign-in and require an explicit success", async (t) => {
  const signal = new AbortController().signal;
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: true }),
  );
  await requestStaffSession("POST", signal, "test-credential");
  await requestStaffSession("DELETE", signal);
  assert.equal(mock.mock.calls[0].arguments[0], "/api/auth/session");
  assert.equal(mock.mock.calls[0].arguments[1].method, "POST");
  assert.deepEqual(JSON.parse(mock.mock.calls[0].arguments[1].body), {
    credential: "test-credential",
  });
  assert.equal(mock.mock.calls[1].arguments[1].method, "DELETE");
  assert.equal(mock.mock.calls[1].arguments[1].body, undefined);
  mock.mock.mockImplementationOnce(async () =>
    Response.json({ error: "Access denied" }, { status: 403 }),
  );
  await assert.rejects(
    requestStaffSession("POST", signal, "test-credential"),
    /Access denied/,
  );
  mock.mock.mockImplementationOnce(async () => Response.json({}));
  await assert.rejects(
    requestStaffSession("DELETE", signal),
    /Sign-out failed/,
  );
});
