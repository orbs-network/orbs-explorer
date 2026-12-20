import assert from "node:assert/strict";
import { test } from "node:test";
import type { ListOrder } from "../packages/domain/src/twap/types";
import { failureGroups } from "../apps/ops/src/lib/failure-groups";
import { previousPageIndex } from "../apps/ops/src/lib/page-history";
import { loadPerpsSnapshots } from "../apps/ops/src/lib/perps-snapshots";
import { countSessions } from "../apps/ops/src/lib/portal-funnel";
import {
  listSetups,
  WorkspaceError,
} from "../apps/ops/src/features/portal-admin/features/admin/workspace-request";

test("named returns skip reopened details and preserve the matching list", () => {
  const list = "/partners/sushi?view=orders&order_set=A&order_sort=oldest";
  const detail = list + "&order_hash=abc";
  const positions = ["/spot?period=30", list, detail, list, detail].map(
    (href, index) => ({ href, top: index * 20 }),
  );
  assert.equal(previousPageIndex(positions, 4, detail, list), 3);
  assert.equal(previousPageIndex(positions, 3, list, "/spot"), 0);
  assert.equal(
    previousPageIndex(positions, 2, detail, list.replace("=A", "=B")),
    undefined,
  );
  assert.equal(previousPageIndex({}, 0, detail, list), undefined);
  assert.equal(previousPageIndex(positions, 1, list, "/spot"), 0);
});

test("failure patterns reconcile failed orders, missing prices and unknown reports", () => {
  const failed = (
    description: string,
    value: string,
    timestamp = "2026-12-12T01:00:00Z",
  ) =>
    ({
      metadata: { status: "failed", description },
      timestamp,
      totalUSDAmount: value,
      order: { witness: { chainId: 137 } },
    }) as ListOrder;
  const orders = [
    failed("TakerError: order deadline has passed or is invalid", "12"),
    failed("INVALID DEADLINE", "3", "2026-12-13T01:00:00Z"),
    failed("", "", "invalid"),
    failed("Insufficient allowance", "0"),
    { metadata: { status: "completed", description: "timeout" } } as ListOrder,
  ];
  const [first, ...rest] = failureGroups(orders);
  assert.equal(first.orders.length, 2);
  assert.equal(first.value, 15);
  assert.equal(first.last - first.first, 86400000);
  assert.equal(rest.find((r) => r.reason === "Unknown")?.priced, 0);
  assert.equal(
    rest.find((r) => r.reason === "Insufficient allowance")?.priced,
    1,
  );
  for (const split of ["day", "pair", "reason"]) {
    const rows = failureGroups(orders, split);
    assert.deepEqual(
      new Set(rows.flatMap((row) => row.orders)),
      new Set(orders.slice(0, 4)),
    );
    assert.equal(
      rows.reduce((n, row) => n + row.orders.length, 0),
      4,
    );
  }
  assert.deepEqual(failureGroups([]), []);
});

test("session funnel counts each document once and excludes out-of-order and missing steps", () => {
  const step = (value: number | null) => ({ step: { value } });
  const row = (
    visit: number | null,
    attempt: number | null,
    success: number | null,
  ) => ({ visit: step(visit), attempt: step(attempt), success: step(success) });
  assert.deepEqual(
    countSessions([
      row(1, 2, 8),
      row(1, null, null),
      row(1, 3, 2),
      row(null, 1, 2),
    ]),
    { visits: 3, attempts: 2, successes: 1 },
  );
  assert.deepEqual(countSessions([]), { visits: 0, attempts: 0, successes: 0 });
});

test("setup errors show safe diagnostics and retry can return an empty list", async (t) => {
  const request = () => listSetups(new AbortController().signal);
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ setups: [] }),
  );
  for (const [status, pattern] of [
    [403, /Access denied/],
    [504, /timed out/],
    [401, /session expired/],
    [503, /unavailable/],
  ] as const) {
    mock.mock.mockImplementationOnce(async () =>
      Response.json(
        { error: "private message" },
        { status, headers: { "X-Request-Id": "ref" } },
      ),
    );
    await assert.rejects(
      request(),
      (e: unknown) =>
        e instanceof WorkspaceError &&
        e.reference === "ref" &&
        pattern.test(e.message) &&
        !e.message.includes("private"),
    );
  }
  assert.deepEqual(await request(), []);
});

test("Perps separates prior reporting pairs from current totals, keeping zero and missing hours distinct", async (t) => {
  const now = Date.now(),
    old = now - 26 * 3600000;
  const snapshot = {
    partnerChainKey: "a:1",
    grossOpenInterestMicros: 0,
    timestamp: new Date(now).toISOString(),
  };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      aggregations: {
        recent: {
          buckets: [
            { key: "b:1", last: { value: old } },
            { key: "a:1", last: { value: now } },
          ],
        },
        current: {
          lanes: {
            buckets: [
              {
                key: "a:1",
                hours: {
                  buckets: [
                    {
                      key: Math.floor(now / 3600000) * 3600000,
                      latest: { hits: { hits: [{ _source: snapshot }] } },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    }),
  );
  const result = await loadPerpsSnapshots();
  assert.deepEqual(result.absent, [{ key: "b:1", last: old }]);
  assert.deepEqual(result.snapshots, [snapshot]);
  assert.equal(result.history["a:1"].at(-1), 0);
  assert.equal(result.history["a:1"][0], null);
});
