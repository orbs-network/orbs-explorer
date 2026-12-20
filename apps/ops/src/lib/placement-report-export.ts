import { PRODUCTS } from "./partner-integrations";
import { configuredFees } from "./taker-fees";
import { csvDate } from "./csv-date";
import { OVERVIEW_STATUSES } from "@orbs/domain/twap/utils/orders-overview";
import { canonicalOverviewQuery } from "./overview-views";
import { reportWindow } from "./placement-report";
import {
  tradingAppOutcome,
  type TradingAppGrouping,
  type TradingAppRow,
} from "./trading-apps-table";

export function placementComparisonExport({
  rows,
  query,
  snapshot,
  grouping,
  search,
  exportedAt,
}: {
  rows: TradingAppRow[];
  query: string;
  snapshot: number;
  grouping: TradingAppGrouping;
  search: string;
  exportedAt: number;
}) {
  const chainIds = new URLSearchParams(query).getAll("chain_id");
  const filters = canonicalOverviewQuery(query);
  const period = new URLSearchParams(filters).get("period") ?? "7";
  const days = period === "all" ? undefined : Number(period);
  const start = days ? snapshot - days * 86_400_000 : undefined;
  const time = (value: number | undefined) =>
    value !== undefined && Number.isFinite(value) && value > 0
      ? new Date(value).toISOString()
      : null;
  const metadata = {
    snapshot_utc: time(snapshot),
    exported_utc: time(exportedAt),
    timezone: "UTC",
    placement_range: reportWindow(start, snapshot),
    previous_range:
      start !== undefined && days
        ? reportWindow(start - days * 86_400_000, start) + " (end exclusive)"
        : null,
    filter_query: filters,
    table_search: search.trim(),
    grouping,
    time_basis:
      "Orders placed in range, with latest reported outcomes at snapshot",
    definitions:
      "Spot orders use network and order hash, with v2 preferred over v1. Legacy TWAP orders use subgraph creation records by network, contract and exchange. Legacy USD totals include positive reported values. Liquidity Hub swaps are server swap records within the reporting period and networks. Order outcomes and placed USD apply only to orders. Placed USD: original reported order size, not executed volume; missing prices excluded, source/time not provided. Failure rate: currently failed / placed orders. Growth: placed order count vs immediately preceding equal range. Share denominator: all scoped orders before table search. Executed volume and unique trading wallets unavailable in history feed.",
  };
  const records = rows.map((row) => ({
    trading_app_id: row.partnerId,
    trading_app: row.partnerName,
    products: row.integration?.products.join(", ") ?? "",
    configured_taker_fee:
      configuredFees(
        row.partnerId,
        row.chainId ? [String(row.chainId)] : chainIds,
        row.legacy || row.integration?.products.includes(PRODUCTS.twap)
          ? "twap"
          : "spot",
      ).join(" | ") || null,
    product_source: row.integration?.productSource ?? null,
    network_id: row.chainId ?? null,
    network: row.chainName ?? null,
    activity_status: row.activityIssue ?? "available",
    orders_placed: row.activityIssue ? null : row.totalOrders,
    placed_usd:
      !row.activityIssue && (row.pricedOrders || !row.totalOrders)
        ? row.totalUsd
        : null,
    priced_orders: row.activityIssue ? null : row.pricedOrders,
    previous_orders: row.previousOrders ?? null,
    order_change_fraction: row.orderChange ?? null,
    failed_fraction: row.failedRate ?? null,
    active_latest_error:
      row.legacy || row.activityIssue ? null : row.activeLatestErrors,
    active_past_deadline:
      row.legacy || row.activityIssue ? null : row.activePastDeadline,
    ...("swapCount" in row && {
      liquidity_hub_swaps: row.swapCount ?? null,
      last_activity_utc: time(row.lastActivity),
    }),
    last_placed_utc: time(row.lastPlaced),
    ...Object.fromEntries(
      Object.keys(OVERVIEW_STATUSES).map((status) => [
        status,
        tradingAppOutcome(row, status as keyof typeof row.groups) ?? null,
      ]),
    ),
  }));
  return { metadata, rows: records };
}

export function placementComparisonCsv(report: {
  metadata: Record<string, unknown>;
  rows: Record<string, unknown>[];
}): string {
  const metadata = { ...report.metadata };
  const period = String(metadata.period);
  if (/^\d+$/.test(period)) {
    metadata.period = period + (period === "1" ? " day" : " days");
  }
  const records = report.rows.map((row) => ({ ...metadata, ...row }));
  if (!records.length) return "";
  const excluded = new Set(
    report.metadata.view === "All partners"
      ? [
          "trading_app_id",
          "view",
          "table_search",
          "activity_status",
          "active_products",
          "total_products",
          "last_spot_order_utc",
          "last_spot_swap_utc",
        ]
      : [],
  );
  const feeFields = [
    "liquidity_hub_fixed_fee_bps",
    "liquidity_hub_partner_surplus_pct",
    "liquidity_hub_user_surplus_pct",
  ];
  const fields = Object.keys(records[0]).filter(
    (field) => !excluded.has(field) && !feeFields.includes(field),
  );
  fields.push(...feeFields.filter((field) => Object.hasOwn(records[0], field)));
  const cell = (value: unknown) => {
    const text = String(value ?? "");
    return `"${(/^[=+\-@\t\r\n]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  };
  return [
    fields,
    ...records.map((row) =>
      fields.map((field) =>
        field.endsWith("_utc") ? csvDate(row[field]) : row[field],
      ),
    ),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
