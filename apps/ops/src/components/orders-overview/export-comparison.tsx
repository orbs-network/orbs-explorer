"use client";

import { liquidityHubFees } from "@/lib/liquidity-hub-fees";
import { configuredFees } from "@/lib/taker-fees";
import { getChainName } from "@orbs/domain/utils/utils";
import { PRODUCTS } from "@/lib/partner-integrations";
import { ExportMenu } from "./export-menu";
import {
  placementComparisonCsv,
  placementComparisonExport,
} from "@/lib/placement-report-export";
import {
  partnerActivitySummary,
  tradingAppNetworks,
  type TradingAppGrouping,
  type TradingAppRow,
} from "@/lib/trading-apps-table";

export function ExportComparison({
  disabled,
  coverage,
  common,
  rows,
  query,
  snapshot,
  grouping,
  search,
}: {
  disabled?: boolean;
  coverage: boolean;
  common: boolean;
  rows: TradingAppRow[];
  query: string;
  snapshot: number;
  grouping: TradingAppGrouping;
  search: string;
}) {
  function buildReport(format: "csv" | "json") {
    const chainIds = new URLSearchParams(query).getAll("chain_id");
    const report =
      coverage || common
        ? {
            metadata: {
              snapshot_utc: new Date(snapshot).toISOString(),
              table_search: search.trim(),
              period: new URLSearchParams(query).get("period") ?? "7",
              view: coverage ? "Liquidity Hub" : "All partners",
            },
            rows: rows.map((row) => {
              const summary = partnerActivitySummary(row, snapshot);
              const chains = row.integration?.liquidityHub;
              const hub = chains?.length
                ? liquidityHubFees(row.partnerId, chains)
                : null;
              return {
                trading_app: row.partnerName,
                ...(common &&
                  format === "csv" && {
                    status:
                      row.totalOrders || row.swapCount || row.lastActivity
                        ? "active"
                        : summary.status === "Inactive" ||
                            summary.entries.some(
                              (item) =>
                                item.product === PRODUCTS.twap &&
                                item.missing &&
                                !item.loading,
                            )
                          ? "inactive"
                          : null,
                  }),
                trading_app_id: row.partnerId,
                liquidity_hub_fixed_fee_bps: hub?.fixedBps ?? null,
                liquidity_hub_partner_surplus_pct: hub?.partnerShare ?? null,
                liquidity_hub_user_surplus_pct: hub?.userShare ?? null,
                networks: tradingAppNetworks(row, coverage)
                  .map(({ product, chains }) => {
                    const names = chains
                      .map((id) => getChainName(id) ?? `Network ${id}`)
                      .join(", ");
                    return coverage ? names : `${product} — ${names || "—"}`;
                  })
                  .join(" | "),
                ...(coverage
                  ? {
                      swaps: row.swapCount ?? null,
                      successful: row.successfulSwaps ?? null,
                      in_progress: row.pendingSwaps ?? null,
                      failed: row.failedSwaps ?? null,
                      last_swap_utc: row.lastSwap
                        ? new Date(row.lastSwap).toISOString()
                        : null,
                    }
                  : {
                      products: summary.entries
                        .map((entry) => entry.label)
                        .join(", "),
                      configured_taker_fee:
                        configuredFees(row.partnerId, chainIds).join(" | ") ||
                        null,
                      website: row.integration?.website ?? null,
                      activity_status: summary.status,
                      active_products: summary.activeCount,
                      total_products: summary.totalProducts,
                      last_activity_by_product_utc: summary.entries
                        .map(
                          (entry) =>
                            entry.label +
                            " — " +
                            (entry.last
                              ? new Date(entry.last).toISOString()
                              : entry.missing || entry.active
                                ? "N/A"
                                : "No activity"),
                        )
                        .join(" | "),
                      last_activity_utc: row.lastActivity
                        ? new Date(row.lastActivity).toISOString()
                        : null,
                    }),
              };
            }),
          }
        : placementComparisonExport({
            rows,
            query,
            snapshot,
            grouping,
            search,
            exportedAt: Date.now(),
          });
    return report;
  }
  return (
    <ReportExport
      buildReport={buildReport}
      snapshot={snapshot}
      name={coverage ? "liquidity-hub-integrations" : "app-comparison"}
      disabled={disabled || !rows.length}
      label="Export trading apps"
      description={
        rows.length +
        " matching trading apps · " +
        (coverage || common
          ? "one row per app"
          : "all rows, scope & definitions")
      }
      kind="Comparison"
    />
  );
}

export function ReportExport({
  buildReport,
  snapshot,
  name,
  disabled,
  label,
  description,
  kind,
}: {
  buildReport: (
    format: "csv" | "json",
  ) => Parameters<typeof placementComparisonCsv>[0];
  snapshot: number;
  name: string;
  disabled?: boolean;
  label: string;
  description: string;
  kind: string;
}) {
  function download(format: "csv" | "json") {
    const report = buildReport(format);
    const content =
      format === "csv"
        ? placementComparisonCsv(report)
        : JSON.stringify(report, null, 2);
    const url = URL.createObjectURL(
      new Blob([content], {
        type: format === "csv" ? "text/csv;charset=utf-8" : "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `ops-${name}-${new Date(snapshot).toISOString().slice(0, 10)}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <ExportMenu
      label={label}
      disabled={disabled}
      description={description}
      kind={kind}
      onExport={download}
    />
  );
}
