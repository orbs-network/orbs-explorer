import assert from "node:assert/strict";
import { test } from "node:test";
import {
  loadPerpsFees,
  loadPerpsRegistry,
  matchPerpsReports,
} from "../apps/ops/src/lib/perps-registry";
import { perpsPartnerRows } from "../apps/ops/src/lib/perps-partners";

const enabled = { partnerId: "quickswap", chainId: "137", status: "enabled" };

test("registry controls membership, table identities, missing reports and history", async (t) => {
  t.mock.method(globalThis, "fetch", (url: URL, options: RequestInit) => {
    assert.equal(url.pathname, "/api/v1/partner-registry");
    assert.ok(options.signal);
    return Response.json({
      schemaVersion: 1,
      lanes: [
        enabled,
        { ...enabled, chainId: "56" },
        { ...enabled, chainId: "42161", status: "disabled" },
        { ...enabled, partnerId: "new" },
      ],
    });
  });
  const registry = await loadPerpsRegistry();
  const keys = ["quickswap:137", "quickswap:42161", "default:31337"];
  const result = matchPerpsReports(registry, {
    snapshots: keys.map((partnerChainKey) => ({
      partnerChainKey,
      openPositionCount: 0,
      grossOpenInterestMicros: 1000000,
      timestamp: "2026-12-20T13:00:00Z",
    })),
    history: Object.fromEntries(keys.map((key) => [key, [1000000]])),
    absent: [{ key: "quickswap:56", last: 123 }],
    hours: [1],
    end: 2,
    truncated: false,
  });
  assert.deepEqual(
    result.snapshots.map((row) => [row.partnerId, row.chainId]),
    [["quickswap", "137"]],
  );
  assert.deepEqual(Object.keys(result.history), ["quickswap:137"]);
  assert.deepEqual(
    result.excluded.map((row) => row.reason),
    ["Disabled", "Not in registry"],
  );
  assert.deepEqual(result.missing, [
    { key: "quickswap:56", last: 123 },
    { key: "new:137", last: undefined },
  ]);
  const grouped = perpsPartnerRows(result.entries, "", false, true);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].grossOpenInterestMicros, 1000000);
  assert.equal(grouped[0].networks.filter((n) => n.missing).length, 1);
  assert.equal(grouped[1].reported, undefined);
  assert.equal(grouped[1].openPositionCount, undefined);
  const split = perpsPartnerRows(result.entries, "", true, false);
  assert.equal(split.length, 3);
  assert.equal(split[0].openPositionCount, 0);
  assert.equal(split[1].grossOpenInterestMicros, undefined);
});

test("registry rejects partial, duplicate and failed responses", async (t) => {
  const responses = [
    Response.json({
      schemaVersion: 1,
      lanes: [enabled, { ...enabled, status: "unknown" }],
    }),
    Response.json({ schemaVersion: 1, lanes: [enabled, enabled] }),
    Response.json({}),
    new Response(null, { status: 503 }),
  ];
  t.mock.method(globalThis, "fetch", () => responses.shift());
  while (responses.length) await assert.rejects(loadPerpsRegistry(), /Perps/);
});

test("registry requests follow cancellation", async (t) => {
  const controller = new AbortController();
  t.mock.method(
    globalThis,
    "fetch",
    (_: URL, options: RequestInit) =>
      new Promise((_, reject) => {
        options.signal?.addEventListener(
          "abort",
          () => reject(options.signal?.reason),
          { once: true },
        );
      }),
  );
  const result = loadPerpsRegistry(controller.signal);
  controller.abort();
  await assert.rejects(result, { name: "AbortError" });
});

test("fees use each network's tier zero, preserving zero and isolating missing rates", async (t) => {
  const tiers: Record<string, number | null> = {
    "app:1": 6,
    "app:56": 0,
    "app:137": null,
    "other:1": 10,
  };
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    assert.equal(url.pathname, "/api/v1/risk-config");
    const key = new Headers(init.headers).get("X-Partner-Chain-Key")!;
    if (key === "app:8453") throw new Error("offline");
    return Response.json({
      feeTiers: [
        { tierLevel: 1, totalFeeRateBps: 9 },
        ...(tiers[key] === null
          ? []
          : [{ tierLevel: 0, totalFeeRateBps: tiers[key] }]),
      ],
    });
  });
  const entries = [...Object.keys(tiers), "app:8453"].map(
    (partnerChainKey) => ({
      partnerChainKey,
      timestamp: "2026-12-20T13:00:00Z",
    }),
  );
  assert.deepEqual(await loadPerpsFees(entries), {
    ...tiers,
    "app:8453": null,
  });
});
