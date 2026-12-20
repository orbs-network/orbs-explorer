import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPartnerIntegrations,
  scopePartnerIntegrations,
} from "../apps/ops/src/lib/partner-integrations";
import {
  buildPartnerActivityRows,
  partnerActivitySummary,
  tradingAppNetworks,
  withSwapActivity,
  sortTradingAppRows,
  tradingAppSwapsHref,
} from "../apps/ops/src/lib/trading-apps-table";
import type { PartnerChainEntry } from "../packages/domain/src/twap/utils/orders-overview";
import type { ListOrder, SpotConfig } from "../packages/domain/src/twap/types";

const adapter = "0x1111111111111111111111111111111111111111";
const config: SpotConfig = {
  "137": {
    dex: {
      quick: { adapter, type: "test", fee: adapter },
      custom: { adapter, type: "test", fee: adapter },
    },
    partnerAdapters: [
      { partnerId: "quickswap", partnerName: "Quick-old-1", adapter },
    ],
  },
  "1": {
    partnerAdapters: [
      { partnerId: "quickswap", partnerName: "Quick", adapter },
    ],
  },
};

test("a migrated partner appears once under Spot even without orders", () => {
  const { rows } = buildPartnerIntegrations(config);
  const filtered = scopePartnerIntegrations(rows, ["quickswap"], []);
  assert.equal(filtered.length, 1);
  const [quick] = filtered;
  assert.deepEqual(quick.spot, [137]);
  assert.deepEqual(quick.catalog, [1]);
  assert.deepEqual(quick.products, ["Spot"]);
  assert.deepEqual(quick.twap, []);
  assert.deepEqual(quick.liquidityHub, []);
  assert.deepEqual(scopePartnerIntegrations(rows, ["quickswap"], ["8453"]), []);
  const [historical] = scopePartnerIntegrations(rows, ["quickswap"], ["1"]);
  assert.deepEqual(historical.products, ["Spot"]);
  const activity = buildPartnerActivityRows(
    scopePartnerIntegrations(rows, [], []),
    [],
    0,
  );
  assert.equal(
    activity.filter((row) => row.partnerId === "quickswap").length,
    1,
  );
  assert.equal(
    activity.find((row) => row.partnerId === "quickswap")?.totalOrders,
    0,
  );
  assert.deepEqual(
    activity.find((row) => row.partnerId === "baseswap")?.integration?.products,
    ["TWAP (old)"],
  );
  assert.ok(!rows.some((row) => row.id === "quick"));
  const [custom] = scopePartnerIntegrations(rows, ["custom"], []);
  assert.deepEqual(custom.spot, [137]);
  assert.deepEqual(custom.twap, []);
});

test("network filters apply to each product, even without Spot history or configuration", () => {
  const { rows, networkOptions } = buildPartnerIntegrations(
    null,
    [],
    [],
    {},
    [],
    {},
    { quickswap: [1], baseswap: [8453] },
  );
  const filtered = scopePartnerIntegrations(rows, [], ["8453"]);
  const base = filtered.find((row) => row.id === "baseswap");
  assert.deepEqual(base?.spot, []);
  assert.deepEqual(base?.twap, [8453]);
  assert.deepEqual(base?.liquidityHub, [8453]);
  assert.ok(networkOptions.some((network) => network.value === "324"));
  assert.deepEqual(scopePartnerIntegrations(rows, ["syncswap"], ["8453"]), []);
  const [quick] = scopePartnerIntegrations(rows, ["quickswap"], ["1"]);
  assert.deepEqual(quick.twap, []);
  assert.deepEqual(quick.liquidityHub, [1]);
});

test("unidentified Spot adapters retain their network and source", () => {
  const partnerId = `adapter-${adapter}`;
  const { rows } = buildPartnerIntegrations(null, [], [], {}, [
    {
      partnerId,
      partnerName: "0x1111…1111",
      chains: [{ chainId: 137 }, { chainId: 1 }],
    },
  ]);
  const scoped = scopePartnerIntegrations(rows, [partnerId], ["137"]);
  assert.equal(scoped.length, 1);
  assert.deepEqual(scoped[0].spot, [137]);
  assert.deepEqual(scoped[0].products, ["Spot"]);
  assert.equal(scoped[0].productSource, "Spot order history");
});

test("server swap evidence identifies Liquidity Hub independently of Spot", () => {
  const { rows } = buildPartnerIntegrations(
    config,
    [],
    [],
    { quickswap: "spot" },
    [],
    {},
    { quickswap: [137, 8453] },
  );
  const [quick] = scopePartnerIntegrations(rows, ["quickswap"], ["137"]);
  assert.deepEqual(quick.products, ["Spot", "Liquidity Hub"]);
  const [row] = buildPartnerActivityRows([quick], [], 0);
  assert.deepEqual(tradingAppNetworks(row, false), [
    { product: "Spot", chains: [137] },
    { product: "Liquidity Hub", chains: [137] },
  ]);
  assert.deepEqual(tradingAppNetworks(row, true), [
    { product: "Liquidity Hub", chains: [137] },
  ]);
  assert.deepEqual(quick.liquidityHub, [137]);
  assert.match(quick.productSource ?? "", /Liquidity Hub server logs/);
  assert.deepEqual(
    scopePartnerIntegrations(rows, ["quickswap"], ["1"])[0].liquidityHub,
    [],
  );
});

test("swap-only activity follows the network scope and keeps an independent count and timestamp", () => {
  const { rows } = buildPartnerIntegrations(
    null,
    [],
    [],
    {},
    [],
    {},
    { "swap-only": [1, 137] },
    [],
    {},
    [
      {
        partnerId: "swap-only",
        chainId: 1,
        count: 2,
        successful: 1,
        pending: 1,
        failed: 0,
        last: 1000,
      },
      {
        partnerId: "swap-only",
        chainId: 137,
        count: 8,
        successful: 5,
        pending: 0,
        failed: 3,
        last: 2000,
      },
    ],
  );
  const integrations = scopePartnerIntegrations(rows, ["swap-only"], ["1"]);
  const orders = buildPartnerActivityRows(integrations, [], 3000);
  const [row] = withSwapActivity(orders, true);
  assert.equal(row.totalOrders, 0);
  assert.equal(row.swapCount, 2);
  assert.equal(row.successfulSwaps, 1);
  assert.equal(row.failedSwaps, 0);
  assert.equal(row.lastSwap, 1000);
  assert.equal(row.lastActivity, 1000);
  assert.equal(withSwapActivity(orders, false)[0].swapCount, undefined);
  assert.equal(
    withSwapActivity([{ ...orders[0], lastPlaced: 2500 }], true)[0]
      .lastActivity,
    2500,
  );
  assert.equal(
    sortTradingAppRows([row, { ...row, swapCount: 5 }], "swapCount", "desc")[0]
      .swapCount,
    5,
  );
  const href = new URL(
    tradingAppSwapsHref(row, "period=1&chain_id=1", 3000),
    "http://localhost",
  );
  assert.equal(href.searchParams.get("chain_id"), "1");
  assert.equal(href.searchParams.get("activity_end"), "3000");
});

test("partner status uses 24 hours while product counts cover the whole period", () => {
  const { rows } = buildPartnerIntegrations(
    config,
    [],
    [],
    {},
    [],
    {},
    { quickswap: [137] },
  );
  const [base] = buildPartnerActivityRows(
    scopePartnerIntegrations(rows, ["quickswap"], []),
    [],
    0,
  );
  const day = 86400000;
  const now = 4 * day;
  const [empty] = withSwapActivity([base], true);
  assert.equal(partnerActivitySummary(empty, now).status, "Inactive");
  assert.equal(partnerActivitySummary(empty, now, true).status, "Unknown");
  assert.equal(
    partnerActivitySummary(base, now, false, true).status,
    "Loading",
  );
  assert.equal(partnerActivitySummary(base, now).activeCount, null);
  const [old] = withSwapActivity(
    [{ ...base, lastPlaced: day, totalOrders: 2 }],
    true,
  );
  const quiet = partnerActivitySummary(old, now);
  assert.equal(quiet.status, "Quiet");
  assert.equal(quiet.activeCount, 1);
  const recent = partnerActivitySummary(
    { ...old, lastSwap: 3 * day, swapCount: 1, lastActivity: 3 * day },
    now,
  );
  assert.equal(recent.status, "Active");
  assert.equal(recent.activeCount, 2);
  assert.deepEqual(
    recent.entries.map((e) => [e.product, e.last]),
    [
      ["Spot", day],
      ["Liquidity Hub", 3 * day],
    ],
  );
});
test("Spot swap and orders use separate Order Sink placements and count as one product", () => {
  const { rows } = buildPartnerIntegrations(
    config,
    [],
    [],
    {},
    [],
    {},
    { quickswap: [137] },
    ["quickswap"],
    { quickswap: ["Spot Swap", "Advanced orders"] },
    [
      {
        partnerId: "quickswap",
        chainId: 137,
        count: 1,
        successful: 1,
        failed: 0,
        pending: 0,
        last: 99000,
      },
    ],
  );
  const scoped = scopePartnerIntegrations(rows, ["quickswap"], []);
  const limit = (start: number, duration: number, chunks = 1) =>
    ({
      timestamp: new Date(start * 1000).toISOString(),
      order: {
        witness: { start: String(start), deadline: String(start + duration) },
      },
      metadata: {
        orderType: "Limit Order",
        expectedChunks: chunks,
        status: "completed",
      },
    }) as ListOrder;
  function activity(orders: ListOrder[]) {
    const [row] = buildPartnerActivityRows(
      scoped,
      [
        {
          partnerId: "quickswap",
          partnerName: "QuickSwap",
          chains: [{ chainId: 137, orders } as PartnerChainEntry],
        },
      ],
      100000,
    );
    return withSwapActivity([row], true)[0];
  }
  const row = activity([limit(40, 180), limit(20, 181), limit(10, 180)]);
  assert.equal(row.lastActivity, 40000);
  assert.equal(row.lastPlaced, 40000);
  assert.equal(row.spotSwapCount, 2);
  const summary = partnerActivitySummary(row, 100000, false, true);
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.totalProducts, 1);
  assert.deepEqual(
    summary.entries.map((e) => [e.label, e.last, e.loading, e.missing]),
    [
      ["Spot orders", 20000, false, false],
      ["Spot swap", 40000, false, false],
    ],
  );
  const reversed = activity([
    limit(50, 180, 2),
    limit(30, 180),
    limit(45, 179),
  ]);
  assert.deepEqual(
    partnerActivitySummary(reversed, 100000).entries.map((e) => e.last),
    [50000, 30000],
  );
  assert.deepEqual(
    partnerActivitySummary(activity([limit(10, 180)]), 100000).entries.map(
      (e) => [e.last, e.active],
    ),
    [
      [undefined, false],
      [10000, true],
    ],
  );
  assert.deepEqual(
    partnerActivitySummary(activity([]), 100000, true).entries.map(
      (e) => e.missing,
    ),
    [true, true],
  );
  const hub = partnerActivitySummary(
    {
      ...row,
      integration: { ...row.integration!, products: ["Spot", "Liquidity Hub"] },
      lastSwap: 99000,
      swapCount: 1,
    },
    100000,
  );
  assert.deepEqual(
    hub.entries.map((e) => e.last),
    [20000, 40000, 99000],
  );
});

test("live partners don't need registration and overrides don't create rows", () => {
  const empty = buildPartnerIntegrations(null);
  assert.ok(!empty.rows.some((row) => row.id === "ring" || row.id === "fenix"));
  const dex = { adapter, type: "test", fee: adapter };
  const { rows, partnerOptions } = buildPartnerIntegrations({
    1: {
      dex: {
        launch: dex,
        ring: dex,
        NewApp: {
          ...dex,
          name: "New App",
          website: "https://new.example/swap",
        },
        unsafe: { ...dex, website: "javascript:alert(1)" },
        quick: { ...dex, website: "https://new.quick.example" },
      },
    },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  assert.equal(byId.get("launch")?.internal, true);
  assert.equal(byId.get("ring")?.internal, false);
  assert.equal(byId.get("ring")?.website, "https://ring.exchange/");
  assert.equal(byId.get("NewApp")?.website, "https://new.example/swap");
  assert.equal(
    partnerOptions.find((option) => option.value === "NewApp")?.label,
    "New App",
  );
  assert.equal(byId.get("unsafe")?.website, undefined);
  assert.equal(byId.get("quickswap")?.website, "https://new.quick.example/");
  assert.ok(!byId.has("quick"));
  assert.deepEqual(scopePartnerIntegrations(rows, ["NewApp"], [])[0].products, [
    "Spot",
  ]);
});

test("Launch is internal for mixed-case log evidence without a Spot config", () => {
  const { rows } = buildPartnerIntegrations(
    null,
    [],
    [],
    { launch: "spot" },
    [],
    {},
    { Launch: [1] },
  );
  const [launch] = scopePartnerIntegrations(rows, ["launch"], []);
  assert.equal(launch.internal, true);
  assert.deepEqual(launch.liquidityHub, [1]);
});
