import BN from "bignumber.js";
import { maxUint256 } from "viem";
import { SpotOrderType, type ListOrder, type Order } from "./types";

function hasSwapDeadline(order: Order | ListOrder): boolean {
  const witness = order.order?.witness;
  const deadline = Number(witness?.deadline);
  const start = Number(witness?.start);
  if (start > 0) return deadline - start === 180;

  // List responses omit the signed start. Receipt can lag signing by several seconds.
  const remaining = deadline - Math.floor(Date.parse(order.timestamp) / 1000);
  return remaining > 0 && remaining <= 180;
}

export const getSpotOrderIsTakeProfit = (order?: Order) => {
  return (
    BN(order?.order.witness.output.stop || "0").gte(maxUint256) ||
    BN(order?.order.witness.output.triggerUpper || "0").gt(0)
  );
};

export const getSpotOrderType = (order?: Order) => {
  const isLimitPrice = BN(order?.order.witness.output.limit || "0").gt(1);
  const isTakeProfit = getSpotOrderIsTakeProfit(order);
  const isStopLoss =
    BN(order?.order.witness.output.triggerLower || "0").gt(0) ||
    (BN(order?.order.witness.output.stop || "0").lt(maxUint256) &&
      BN(order?.order.witness.output.stop || "0").gt(0));
  const isTWAP = (order?.metadata.expectedChunks || 1) > 1;
  if (isTakeProfit) return SpotOrderType.TAKE_PROFIT;
  if (isLimitPrice) {
    if (isStopLoss) return SpotOrderType.STOP_LOSS_LIMIT;
    if (isTWAP) return SpotOrderType.TWAP_LIMIT;
    return order && hasSwapDeadline(order)
      ? SpotOrderType.SWAP
      : SpotOrderType.LIMIT;
  }
  if (isStopLoss) return SpotOrderType.STOP_LOSS_MARKET;
  return isTWAP ? SpotOrderType.TWAP_MARKET : SpotOrderType.MARKET;
};

const categoryLabels: Record<SpotOrderType, string> = {
  [SpotOrderType.STOP_LOSS_LIMIT]: "Stop loss",
  [SpotOrderType.STOP_LOSS_MARKET]: "Stop loss",
  [SpotOrderType.TAKE_PROFIT]: "Take profit",
  [SpotOrderType.LIMIT]: "Limit",
  [SpotOrderType.SWAP]: "Swap",
  [SpotOrderType.TWAP_LIMIT]: "TWAP",
  [SpotOrderType.TWAP_MARKET]: "TWAP",
  [SpotOrderType.MARKET]: "Market",
};

export const parseOrderType = (type: SpotOrderType): string =>
  categoryLabels[type];

export function getSpotOrderCategory(order: Order | ListOrder): string {
  if ("signature" in order && order.order?.witness?.output)
    return parseOrderType(getSpotOrderType(order));

  const raw = order.metadata.orderType?.trim() || "";
  const normalized = raw.toLowerCase().replace(/[_-]/g, " ");
  if (/take\s*profit|\btp\b/.test(normalized)) return "Take profit";
  if (/stop\s*loss|\bsl\b/.test(normalized)) return "Stop loss";
  if (/twap|scheduled/.test(normalized) || order.metadata.expectedChunks > 1)
    return "TWAP";
  if (/limit/.test(normalized))
    return hasSwapDeadline(order) ? "Swap" : "Limit";
  if (/^market(?: order)?$/.test(normalized)) return "Market";
  if (/^swap(?: order)?$/.test(normalized)) return "Swap";
  return raw;
}
