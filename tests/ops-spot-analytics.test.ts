import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchSpotAnalytics } from "../apps/ops/src/features/portal-admin/features/spot-analytics/api";
import { summarizeOrders } from "../apps/ops/src/features/portal-admin/features/spot-analytics/order-activity";

test("Spot analytics isolates shared Launch orders by exact platform and preserves dedicated adapters", async () => {
  const original = globalThis.fetch;
  const adapter = "0x" + "1".repeat(40);
  const signal = new AbortController().signal;
  const id = "demoDex";
  let exchange = "Launch";
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/status")
      return Response.json({
        chains: [
          { chainId: 42161, exchanges: [{ name: exchange, address: adapter }] },
        ],
      });
    assert.equal(url.searchParams.get("exchange"), adapter);
    assert.equal(
      url.searchParams.get("platform"),
      exchange === "demoDex" ? null : id,
    );
    const order = (hash: string, platformId?: string, chainId = 42161) => ({
      hash,
      timestamp: new Date(Date.now() - 60_000).toISOString(),
      exchangeAdapter: adapter,
      totalUSDAmount: "125",
      metadata: {
        status: "completed",
        platformId,
        chunkSummary: { success: 1 },
      },
      order: { witness: { chainId } },
    });
    return Response.json({
      orders:
        exchange === id
          ? [order("legacy")]
          : [
              order("other", "demoDex1"),
              order("wrongCase", "demodex"),
              order("unknown"),
              order("empty", ""),
              order("otherChain", id, 1),
              order("mine", id),
              order("mine", id),
            ],
    });
  };
  try {
    for (exchange of ["Launch", "Launch-old-1", id]) {
      const data = await fetchSpotAnalytics(id, "30d", signal, 42161);
      const activity = summarizeOrders(data.orders, data.window);
      assert.equal(activity.total, 1);
      assert.equal(activity.placedValue, 125);
      assert.deepEqual(
        activity.feeOrders.map((order) => order.hash),
        [exchange === id ? "legacy" : "mine"],
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});
