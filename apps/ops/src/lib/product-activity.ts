import type { TradingAppRow } from "./trading-apps-table";
import { PRODUCTS } from "./partner-integrations";

export const twapStatuses = [
  "completed",
  "active",
  "cancelled",
  "expired",
] as const;
export const swapStatuses = ["successful", "pending", "failed"] as const;
export type ActivityStatus =
  | (typeof twapStatuses)[number]
  | (typeof swapStatuses)[number]
  | "other";
function totals() {
  return { count: 0, usd: 0, priced: 0, apps: 0 };
}
function add(
  target: ReturnType<typeof totals>,
  count: number,
  usd = 0,
  priced = 0,
) {
  target.count += count;
  target.usd += usd;
  target.priced += priced;
}

export function summarizeProduct(
  rows: TradingAppRow[],
  product: "twap" | "liquidityHub",
) {
  const current = totals(),
    previous = totals();
  const statuses = new Map<
    ActivityStatus,
    ReturnType<typeof totals> & { partners: Map<TradingAppRow, number> }
  >();
  const reasons = new Map<string, number>();
  let loading = 0,
    missing = 0,
    available = 0,
    incompleteReasons = false;
  const keys = product === "twap" ? twapStatuses : swapStatuses;
  for (const key of keys)
    statuses.set(key, { ...totals(), partners: new Map() });
  function outcome(
    row: TradingAppRow,
    key: ActivityStatus,
    count: number,
    values?: { usd: number; priced: number },
  ) {
    if (!count) return;
    const entry = statuses.get(key) ?? {
      ...totals(),
      partners: new Map<TradingAppRow, number>(),
    };
    add(entry, count, values?.usd, values?.priced);
    entry.partners.set(row, (entry.partners.get(row) ?? 0) + count);
    statuses.set(key, entry);
  }
  for (const row of rows) {
    if (!row.integration?.products.includes(PRODUCTS[product])) continue;
    const before = current.count,
      prior = previous.count;
    if (product === "twap") {
      const data = row.legacy;
      if (!data) {
        if (row.activityIssue === "loading") loading++;
        else missing++;
        continue;
      }
      add(current, data.totalOrders, data.totalUsd, data.pricedOrders);
      add(
        previous,
        data.previousOrders ?? 0,
        data.previousUsd,
        data.previousPriced,
      );
      for (const status of twapStatuses)
        outcome(
          row,
          status,
          data.outcomes[status],
          data.outcomeValues?.[status],
        );
    } else {
      for (const record of row.integration.swapActivity) {
        add(current, record.count, record.usd, record.priced);
        if (record.previous)
          add(
            previous,
            record.previous.count,
            record.previous.usd,
            record.previous.priced,
          );
        for (const status of swapStatuses)
          outcome(row, status, record[status], record.values?.[status]);
        const other =
          record.count - record.successful - record.pending - record.failed;
        if (other > 0) {
          // The server also includes unrecognized statuses in its overall USD sum.
          const remaining = swapStatuses.reduce(
            (amount, key) => ({
              priced: amount.priced - (record.values?.[key]?.priced ?? 0),
              usd: amount.usd - (record.values?.[key]?.usd ?? 0),
            }),
            { priced: record.priced ?? 0, usd: record.usd ?? 0 },
          );
          outcome(row, "other", other, {
            priced: remaining.priced,
            usd: remaining.priced ? Math.max(0, remaining.usd) : 0,
          });
        }
        if (record.failed && !record.failures) incompleteReasons = true;
        for (const failure of record.failures ?? []) {
          const reason = failure.reason.trim();
          if (reason)
            reasons.set(reason, (reasons.get(reason) ?? 0) + failure.count);
        }
      }
    }
    available++;
    if (current.count > before) current.apps++;
    if (previous.count > prior) previous.apps++;
  }
  const leading = incompleteReasons
    ? undefined
    : [...reasons].sort((a, b) => b[1] - a[1])[0];
  return { current, previous, statuses, loading, missing, available, leading };
}
