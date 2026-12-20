import type { ListOrder } from "@orbs/domain/twap/types";
import { getTwapOrderChainId } from "@orbs/domain/twap/utils";
import { getOverviewOrderStatus } from "@orbs/domain/twap/utils/orders-overview";
import { getFailureReason, reportedNumber } from "./order-diagnostics";

export function failureSymptom(order: ListOrder) {
  const text = getFailureReason(order)
    ?.trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (
    !text ||
    /^(no failure reason reported|unknown( error)?|unknownerror)$/.test(text)
  )
    return "Unknown";
  if (/deadline (has passed|expired|is invalid)|invalid deadline/.test(text))
    return "Expired or invalid deadline";
  if (/insufficient (funds|balance)/.test(text)) return "Insufficient balance";
  if (/insufficient allowance/.test(text)) return "Insufficient allowance";
  if (/slippage/.test(text)) return "Slippage reported";
  if (/timed out|timeout/.test(text)) return "Timeout reported";
  return text;
}

export function failureGroups(orders: ListOrder[], split = "reason") {
  const groups = new Map<
    string,
    {
      key: string;
      reason: string;
      slice: string;
      orders: ListOrder[];
      first: number;
      last: number;
      priced: number;
      value: number;
    }
  >();
  for (const order of orders) {
    if (getOverviewOrderStatus(order) !== "failed") continue;
    const reason = failureSymptom(order);
    const time = Date.parse(order.timestamp);
    let slice = "",
      identity = "";
    if (split === "day") {
      slice = identity = Number.isFinite(time)
        ? new Date(time).toISOString().slice(0, 10)
        : "Unknown date";
    } else if (split === "pair") {
      const chain = getTwapOrderChainId(order) ?? "Unknown network";
      const src = order.inputToken?.toLowerCase() || "Unknown";
      const dst = order.outputToken?.toLowerCase() || "Unknown";
      identity = JSON.stringify([chain, src, dst]);
      slice =
        [
          order.metadata.srcToken?.symbol || src,
          order.metadata.dstToken?.symbol || dst,
        ].join(" → ") +
        " · " +
        chain;
    }
    const key = JSON.stringify([reason, identity]);
    const group = groups.get(key) ?? {
      key,
      reason,
      slice,
      orders: [] as ListOrder[],
      first: Infinity,
      last: -Infinity,
      priced: 0,
      value: 0,
    };
    group.orders.push(order);
    if (Number.isFinite(time)) {
      group.first = Math.min(group.first, time);
      group.last = Math.max(group.last, time);
    }
    const value = reportedNumber(order.totalUSDAmount);
    if (value !== undefined) {
      group.priced++;
      group.value += value;
    }
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => b.orders.length - a.orders.length || b.value - a.value,
  );
}
