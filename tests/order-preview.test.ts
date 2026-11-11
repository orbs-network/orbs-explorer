import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { spotOrderQueryOptions } from "../packages/domain/src/twap/order-query";
import { previewFilledAmount } from "../packages/domain/src/twap/order-preview";
import type { Order, OrderChunk } from "../packages/domain/src/twap/types";

const input = `0x${"a".repeat(40)}`;
const output = `0x${"b".repeat(40)}`;
const order = (chunks: Partial<OrderChunk>[]) =>
  ({
    order: { witness: { input: { token: input }, output: { token: output } } },
    metadata: { chunks },
  }) as Order;

test("preview receipts include only successful matching-token fills and retain integer precision", () => {
  const full = order([
    {
      status: "success",
      inToken: input,
      inAmount: "9007199254740993000",
      outToken: output,
      outAmount: "9007199254740993001",
    },
    { status: "success", inAmount: "2", outAmount: "3" },
    { status: "error", inAmount: "10000", outAmount: "10000" },
  ]);
  assert.equal(previewFilledAmount(full, "input"), "9007199254740993002");
  assert.equal(previewFilledAmount(full, "output"), "9007199254740993004");
  assert.equal(
    previewFilledAmount(
      order([{ status: "success", outAmount: "0" }]),
      "output",
    ),
    "0",
  );
});

test("preview receipts distinguish missing or invalid results from an actual zero receipt", () => {
  for (const chunks of [
    [],
    [{ status: "taken" }],
    [{ status: "success" }],
    [{ status: "success", outAmount: "2" }, { status: "success" }],
    [{ status: "success", outAmount: "-1" }],
    [{ status: "success", outAmount: "1e6" }],
    [{ status: "success", outAmount: "2", outToken: input }],
  ])
    assert.equal(previewFilledAmount(order(chunks), "output"), undefined);
});

test("preview and detail queries share their identity while keeping sources and environments isolated", () => {
  const client = new QueryClient();
  const hash = `0x${"ab".repeat(32)}`;
  const options = spotOrderQueryOptions({ hash, source: "v2" }, client);
  client.setQueryData(options.queryKey, order([]));
  assert.ok(
    client.getQueryData(
      spotOrderQueryOptions({ hash, source: "v2" }, client).queryKey,
    ),
  );
  assert.equal(
    client.getQueryData(
      spotOrderQueryOptions({ hash, source: "v1" }, client).queryKey,
    ),
    undefined,
  );
  assert.equal(
    client.getQueryData(
      spotOrderQueryOptions(
        {
          hash,
          source: "v2",
          sinkApiUrl: "https://order-sink-dev.orbs.network",
        },
        client,
      ).queryKey,
    ),
    undefined,
  );
  assert.equal(
    spotOrderQueryOptions({ hash: "invalid" }, client).enabled,
    false,
  );
  assert.equal(spotOrderQueryOptions({}, client).enabled, false);
  client.clear();
});
