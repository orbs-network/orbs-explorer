import assert from "node:assert/strict";
import { test } from "node:test";
import { loadDexMetrics } from "../packages/domain/src/liquidity-hub/dex-metrics";
import { getLHPartners } from "../packages/domain/src/liquidity-hub/dashboard";

test("Liquidity Hub includes new partners and merges aliases across pages", async () => {
  const bucket = (dex: string, chain: number) => ({
    key: { dex, chain },
    volume: { value: 50 },
    fees: { value: 1 },
  });
  const cursor = { dex: "quick", chain: 137 };
  let calls = 0;
  const rows = await loadDexMetrics(async (query) => {
    const {
      aggs: {
        partners: { composite },
      },
    } = query as { aggs: { partners: { composite: { after?: unknown } } } };
    assert.deepEqual(composite.after, calls ? cursor : undefined);
    return {
      aggregations: {
        partners:
          calls++ === 0
            ? { buckets: [bucket("quick", 137)], after_key: cursor }
            : { buckets: [bucket("QuickSwap", 137), bucket("NewDex", 1)] },
      },
    };
  });
  assert.equal(calls, 2);
  assert.deepEqual(rows, [
    { partnerId: "quickswap", chainId: 137, volume: 100, fees: 2 },
    { partnerId: "newdex", chainId: 1, volume: 50, fees: 1 },
  ]);
  assert.deepEqual(
    getLHPartners(["quick", "QuickSwap", "NewDex"]).map((p) => p.partnerId),
    ["newdex", "quickswap"],
  );
});
