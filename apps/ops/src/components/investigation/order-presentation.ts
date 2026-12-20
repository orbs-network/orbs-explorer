import { formatUnits, parseUnits } from "viem";
import {
  getSpotOrderLimitPrice,
  parseChunkDescription,
} from "@orbs/domain/twap/utils";
import { getTargetDifferenceLabel } from "@orbs/domain/activity/order-condition";
import type { ListOrder, Order, OrderChunk } from "@orbs/domain/twap/types";
import { getOverviewOrderStatus } from "@orbs/domain/twap/utils/orders-overview";
import { hasLastExecutionError } from "../../lib/order-diagnostics";
import { getChainName } from "@orbs/domain/utils/utils";
import { OVERVIEW_STATUSES } from "@orbs/domain/twap/utils/orders-overview";
import {
  isExecutionErrorChunk,
  listOrderMessage,
  parseReportedTime,
} from "../../lib/order-evidence";

/** Keep reported status text separate from evidence of the latest chunk failure. */
export function orderListMessage(order: ListOrder): {
  text: string;
  error: boolean;
} {
  return listOrderMessage(order);
}

/** Describe the current lifecycle without promoting a historical error to a failure. */
export function orderSummaryHeading(
  order: ListOrder,
  message: string,
  executionError: boolean,
): string {
  const status = getOverviewOrderStatus(order);
  if (status === "active") {
    if (executionError) return "Latest attempt failed";
    if (/price.*(?:condition|target)|trigger price not met/i.test(message))
      return "Waiting for target price";
    return "Order is active";
  }
  return {
    completed: "Order completed",
    partial: "Order partly completed",
    cancelled: "Order cancelled",
    expired: "Order expired",
    failed: "Order failed",
    unknown: "Order status unavailable",
  }[status];
}

/** Execution errors have their own column; keep the current outcome concise. */
export function orderRowStatus(order: ListOrder): string {
  const status = getOverviewOrderStatus(order);
  if (status !== "active") return OVERVIEW_STATUSES[status].label;
  if (hasLastExecutionError(order)) return "Active";
  const metadata = order.metadata;
  const states = [
    metadata.status,
    metadata.displayOnlyStatus,
    metadata.chunkSummary?.lastChunkStatus,
  ];
  const waitingState = states.some((value) =>
    /^(pending|waiting|pending[-_ ]price[-_ ]check)$/i.test(
      value?.trim() ?? "",
    ),
  );
  const reasons = [
    metadata.chunkSummary?.lastChunkDescription,
    metadata.displayOnlyStatusDescription,
    metadata.description,
  ];
  const waitingReason = reasons.some((value) =>
    /\bwaiting\b|\bprice\b[^.\n]*\b(?:condition|target)\b/i.test(value ?? ""),
  );
  return waitingState || waitingReason ? "Active · waiting" : "Active";
}

export function compactOrderNetwork(chainId: number | undefined): {
  label: string;
  title: string;
} {
  const name = getChainName(chainId);
  if (!name) {
    const label =
      chainId === undefined ? "Chain unreported" : `Unlisted chain ${chainId}`;
    return { label, title: label };
  }
  return {
    label: name,
    title: `${name} · Chain ${chainId}`,
  };
}

/** The caller supplies one shared clock; no render-time wall clock or implied execution timing. */
export function relativeOrderTime(value: unknown, now: number): string {
  const placed = reportedTime(value);
  if (placed === undefined || !Number.isFinite(now) || now <= 0)
    return "Unreported";
  const difference = now - placed;
  const elapsed = Math.abs(difference);
  if (elapsed < 60_000) return difference >= 0 ? "just now" : "in <1m";
  const [size, unit] =
    elapsed < 3_600_000
      ? [60_000, "m"]
      : elapsed < 86_400_000
        ? [3_600_000, "h"]
        : [86_400_000, "d"];
  const label = `${Math.floor(elapsed / Number(size))}${unit}`;
  return difference >= 0 ? `${label} ago` : `in ${label}`;
}

/** A reported timestamp is not an execution timestamp or a latency measurement. */
export function reportedTime(value: unknown): number | undefined {
  return parseReportedTime(value);
}

export function reportedScheduleValue(
  ...values: unknown[]
): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value) && value > 0)
      return String(value);
  }
}

export function sortedOrderChunks(chunks: OrderChunk[]): OrderChunk[] {
  return [...chunks].sort(
    (a, b) =>
      (reportedTime(b.timestamp) ?? reportedTime(b.createdAt) ?? 0) -
        (reportedTime(a.timestamp) ?? reportedTime(a.createdAt) ?? 0) ||
      b.index - a.index,
  );
}

export function latestOrderError(order: Order): OrderChunk | undefined {
  return sortedOrderChunks(order.metadata.chunks ?? []).find(
    isExecutionErrorChunk,
  );
}

export {
  tokenUnits,
  compactTokenAmount,
} from "@orbs/domain/utils/token-amount";

export interface OutputShortfall {
  balance: string;
  orderMinimum: string;
  fees: string;
  required: string;
  executionMinimum: string;
  availableAfterFees: string;
  shortfall: string;
}

/** Contract output-token units; required includes fees and the higher order/execution minimum. */
export function parseOutputShortfall(
  message: string,
): OutputShortfall | undefined {
  const match = message.match(
    /Swap output insufficient:\s*balance=(\d+),\s*resolved=(\d+),\s*fees=(\d+),\s*required=(\d+)(?![\w.])/i,
  );
  if (!match) return;
  const [, balance, orderMinimum, fees, required] = match;
  const balanceValue = BigInt(balance);
  const feeValue = BigInt(fees);
  const requiredValue = BigInt(required);
  if (
    balanceValue >= requiredValue ||
    requiredValue < BigInt(orderMinimum) + feeValue
  )
    return;
  return {
    balance,
    orderMinimum,
    fees,
    required,
    executionMinimum: (requiredValue - feeValue).toString(),
    availableAfterFees: (balanceValue > feeValue
      ? balanceValue - feeValue
      : BigInt(0)
    ).toString(),
    shortfall: (requiredValue - balanceValue).toString(),
  };
}

export function chunkOutputShortfall(
  chunk: OrderChunk,
): OutputShortfall | undefined {
  for (const reason of [
    chunk.description,
    chunk.extraTitleTranslated,
    chunk.extraTitle,
  ]) {
    if (!reason) continue;
    const decoded = parseChunkDescription(reason);
    const amounts =
      parseOutputShortfall(reason) ??
      (decoded.type === "error"
        ? parseOutputShortfall(decoded.text)
        : undefined);
    if (amounts) return amounts;
  }
}

export function failedOutputComparison(chunk: OrderChunk, full: Order) {
  const output = full.order.witness.output;
  const sameToken =
    !chunk.outToken ||
    chunk.outToken.toLowerCase() === output.token?.toLowerCase();
  const orderMinimum =
    sameToken && /^\d+$/.test(output.limit)
      ? getSpotOrderLimitPrice(full)
      : undefined;
  // The service appends the exact quote and target in output-token base units.
  const priceCheck = [
    chunk.description,
    chunk.extraTitleTranslated,
    chunk.extraTitle,
  ]
    .map((reason) =>
      reason?.match(
        /Price can't meet condition:\s*expected ([\d,]+(?:\.\d+)?),\s*got ([\d,]+(?:\.\d+)?)(?:\s*\((\d+)\s+vs\.?\s+(\d+)\))?/i,
      ),
    )
    .find((match) => match);
  const decimalAmounts = Boolean(priceCheck && !priceCheck[3]);
  const minimum =
    priceCheck?.[4] ??
    priceCheck?.[1].replaceAll(",", "") ??
    orderMinimum ??
    chunk.minOut;
  const solverOutput = chunk.solverReportedOutput?.outputAmount;
  const hasQuote = /^\d+$/.test(solverOutput ?? "");
  const available =
    priceCheck?.[3] ??
    priceCheck?.[2].replaceAll(",", "") ??
    (hasQuote ? solverOutput : chunk.outAmount);
  const precision = decimalAmounts
    ? Math.max(
        minimum?.split(".")[1]?.length ?? 0,
        available?.split(".")[1]?.length ?? 0,
      )
    : 0;
  const validAmount = decimalAmounts ? /^\d+(?:\.\d+)?$/ : /^\d+$/;
  const delta =
    minimum &&
    available &&
    precision <= 255 &&
    validAmount.test(minimum) &&
    validAmount.test(available)
      ? parseUnits(available, precision) - parseUnits(minimum, precision)
      : undefined;
  return {
    decimalAmounts,
    minimum,
    minimumLabel: priceCheck
      ? "Minimum at price check"
      : orderMinimum === undefined
        ? "Trade minimum"
        : "User minimum",
    available,
    outputLabel: priceCheck
      ? "Quoted output"
      : hasQuote
        ? "Solver quote"
        : "Reported output",
    difference:
      delta === undefined
        ? undefined
        : formatUnits(delta < BigInt(0) ? -delta : delta, precision),
    differenceLabel:
      delta === undefined || delta === BigInt(0)
        ? "Difference"
        : delta < BigInt(0)
          ? "Below minimum"
          : "Above minimum",
  };
}

/** Service condition amounts are already decimal-adjusted; group digits without rescaling or rounding. */
function conditionAmount(value: string, symbol?: string): string {
  const [integer, fraction] = value.replaceAll(",", "").split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${grouped}${fraction === undefined ? "" : `.${fraction}`}${symbol ? ` ${symbol}` : ""}`;
}

/** Keep raw service values in the disclosure, never infer units or a cause. */
export function conciseOrderMessage(
  message: string,
  outputSymbol?: string,
): string {
  if (parseOutputShortfall(message))
    return "Swap output is below the required minimum after fees.";
  const firstLine = message.split("\n")[0].trim();
  const expiry = firstLine.match(
    /^(?:Deadline reached|(?:Order )?expired),\s*last state:\s*(.+)$/i,
  );
  const check = expiry?.[1] ?? firstLine;
  const condition = check.match(
    /^Price can't meet condition: expected ([\d.,]+), got ([\d.,]+)/i,
  );
  if (condition) {
    const raw = check.match(/\((\d+)\s+vs\.?\s+(\d+)\)/i);
    const difference = raw
      ? getTargetDifferenceLabel(raw[1], raw[2])
      : getTargetDifferenceLabel(condition[2], condition[1]);
    const expected = conditionAmount(condition[1], outputSymbol);
    const current = conditionAmount(condition[2], outputSymbol);
    return expiry
      ? `Deadline reached. Last check: minimum required ${expected}, quoted output ${current}${difference ? ` (${difference})` : ""}.`
      : `Trading condition not met: expected ${expected}, currently ${current}${difference ? ` (${difference})` : ""}.`;
  }
  const trigger = check.match(
    /^Trigger price not met,\s*current output\s+([\d.,]+)\s*[<>]\s*trigger(?:Lower|Upper)?\s+([\d.,]+)/i,
  );
  if (trigger) {
    const difference = getTargetDifferenceLabel(trigger[1], trigger[2]);
    const target = conditionAmount(trigger[2], outputSymbol);
    const current = conditionAmount(trigger[1], outputSymbol);
    return expiry
      ? `Deadline reached. Last check: trigger target ${target}, quoted output ${current}${difference ? ` (${difference})` : ""}.`
      : `Trigger condition not met: target ${target}, currently ${current}${difference ? ` (${difference})` : ""}.`;
  }
  const readable = firstLine.replace(/\s*\(\d{16,}\s+vs\.?\s+\d{16,}\)/g, "");
  return readable.length > 240 ? `${readable.slice(0, 237)}…` : readable;
}

/** Plain-language row summary; the untouched report remains in Technical details. */
export function orderReasonSummary(message: string): string {
  if (/price.*(?:condition|target)|trigger price not met/i.test(message))
    return /deadline|expired/i.test(message)
      ? "Expired before target price"
      : "Waiting for target price";
  if (/revert(?:ed|ing)?/i.test(message)) return "Transaction reverted";
  if (/\brpc\b|network error|connection (?:refused|reset)/i.test(message))
    return "Network request failed";
  if (/insufficient.*(?:funds|balance|allowance)/i.test(message))
    return "Insufficient funds or allowance reported";
  if (/deadline|expired/i.test(message)) return "Deadline reached";
  if (/cancel/i.test(message)) return "Order cancelled";
  if (/chunk executed successfully|all chunks successful/i.test(message))
    return "Trade completed successfully";
  const text = conciseOrderMessage(message);
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

export function isZeroOutputLimit(value: unknown): boolean {
  return typeof value === "string" && /^0+$/.test(value.trim());
}

/** A past service timestamp is evidence, not an upcoming execution promise. */
export function orderScheduleLabel(
  kind: "eligible" | "price" | "retry",
  value: unknown,
  snapshot: number,
): string {
  const time = reportedTime(value);
  const upcoming =
    time !== undefined &&
    Number.isFinite(snapshot) &&
    snapshot > 0 &&
    time > snapshot;
  if (kind === "price")
    return upcoming ? "Next reported price check" : "Reported price check time";
  if (kind === "retry")
    return upcoming ? "Retry eligible after" : "Reported retry eligibility";
  return upcoming ? "Next reported eligible time" : "Reported eligible time";
}
