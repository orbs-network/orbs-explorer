import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeProduct } from "../apps/ops/src/lib/product-activity";
import type { TradingAppRow } from "../apps/ops/src/lib/trading-apps-table";

test("swap summaries count apps once across networks and keep prior-only apps", () => {
  const swap = {
    count: 3,
    successful: 1,
    pending: 1,
    failed: 1,
    priced: 2,
    usd: 40,
    failures: [{ reason: "No quote", count: 1 }],
    values: { failed: { priced: 1, usd: 25 } },
  };
  const rows = [
    {
      integration: { products: ["Liquidity Hub"], swapActivity: [swap, swap] },
    },
    {
      integration: {
        products: ["Liquidity Hub"],
        swapActivity: [
          {
            count: 0,
            pending: 0,
            successful: 0,
            failed: 0,
            previous: { count: 4, priced: 3, usd: 100 },
          },
        ],
      },
    },
    { integration: { products: ["Spot"], swapActivity: [swap] } },
  ] as unknown as TradingAppRow[];
  const data = summarizeProduct(rows, "liquidityHub");
  assert.deepEqual(data.current, { count: 6, apps: 1, priced: 4, usd: 80 });
  assert.deepEqual(data.previous, { count: 4, apps: 1, priced: 3, usd: 100 });
  assert.deepEqual(data.leading, ["No quote", 2]);
  assert.equal(data.statuses.get("failed")?.partners.get(rows[0]), 2);
  assert.equal(data.statuses.get("failed")?.usd, 50);
  assert.equal(
    [...data.statuses.values()].reduce((n, s) => n + s.count, 0),
    6,
  );
});

test("TWAP preserves missing, loading and unpriced records separately", () => {
  const integration = { products: ["TWAP (old)"] };
  const data = summarizeProduct(
    [
      { integration, activityIssue: "loading" },
      { integration, activityIssue: "unavailable" },
      {
        integration,
        legacy: {
          totalOrders: 2,
          totalUsd: 0,
          pricedOrders: 0,
          previousOrders: 1,
          previousUsd: 15,
          previousPriced: 1,
          outcomes: { active: 1, completed: 0, cancelled: 0, expired: 1 },
        },
      },
    ] as unknown as TradingAppRow[],
    "twap",
  );
  assert.equal(data.loading, 1);
  assert.equal(data.missing, 1);
  assert.equal(data.available, 1);
  assert.equal(data.current.count, 2);
  assert.equal(data.current.priced, 0);
  assert.equal(data.previous.usd, 15);
  assert.equal(data.statuses.get("expired")?.count, 1);
});
