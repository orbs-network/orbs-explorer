import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeProduct } from "../apps/ops/src/lib/product-activity";
import type { TradingAppRow } from "../apps/ops/src/lib/trading-apps-table";

test("unrecognized swap statuses retain their share of swap input value", () => {
  const record = {
    count: 3,
    successful: 2,
    pending: 0,
    failed: 0,
    usd: 100,
    priced: 3,
    values: {
      successful: { priced: 2, usd: 80 },
      pending: { priced: 0, usd: 0 },
      failed: { priced: 0, usd: 0 },
    },
  };
  const data = summarizeProduct(
    [
      { integration: { products: ["Liquidity Hub"], swapActivity: [record] } },
    ] as unknown as TradingAppRow[],
    "liquidityHub",
  );
  assert.equal(data.statuses.get("other")?.usd, 20);
  assert.equal(
    [...data.statuses.values()].reduce((total, row) => total + row.usd, 0),
    data.current.usd,
  );
});
