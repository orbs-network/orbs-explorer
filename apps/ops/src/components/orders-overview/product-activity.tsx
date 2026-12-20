"use client";

import { ProductActivitySkeleton } from "@/components/loading-skeletons";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@orbs/ui/controls/button";
import { OutcomeDistribution } from "./outcome-distribution";
import { placementChange } from "@/lib/placement-report";
import {
  type ActivityStatus,
  type summarizeProduct,
} from "@/lib/product-activity";
import {
  tradingAppActivityHref,
  tradingAppSwapsHref,
} from "@/lib/trading-apps-table";
import { ReportExport } from "./export-comparison";
import { ActivityMetrics } from "./orders-overview";
import { formatOrderUsd } from "./overview-display";

type Summary = ReturnType<typeof summarizeProduct>;
const labels: Record<ActivityStatus, string> = {
  completed: "Completed",
  active: "Active",
  cancelled: "Cancelled",
  expired: "Expired",
  successful: "Successful",
  pending: "In progress",
  failed: "Failed",
  other: "Other",
};
const value = (data: Summary["current"]) =>
  data.priced || !data.count ? data.usd : undefined;

export function ProductActivity({
  data,
  hub,
  period,
  query,
  snapshot,
  state,
}: {
  data: Summary;
  hub: boolean;
  period: string;
  query: string;
  snapshot: number;
  state?: "loading" | "unavailable" | "available";
}) {
  const [selected, setSelected] = useState<ActivityStatus>();
  const { current, previous, statuses, leading } = data;
  const title = hub ? "Liquidity Hub swap activity" : "TWAP placement activity";
  const noun = hub ? "swaps" : "orders";
  const expanded = selected ? statuses.get(selected) : undefined;
  const metrics = [
    {
      label: hub ? "Swaps initiated" : "Orders opened",
      now: current.count,
      before: previous.count,
    },
    {
      label: hub ? "Swap input value (USD)" : "Placed value (USD)",
      now: value(current),
      before: value(previous),
      money: true,
      note:
        current.priced < current.count
          ? (current.count - current.priced).toLocaleString() +
            " " +
            noun +
            " without a USD value"
          : undefined,
    },
    { label: "Apps with " + noun, now: current.apps, before: previous.apps },
  ];
  const loading = state === "loading" || data.loading > 0;
  const unavailable =
    state === "unavailable" || (!data.available && data.missing > 0);
  function buildReport() {
    const filters = new URLSearchParams(query);
    return {
      metadata: {
        product: hub ? "Liquidity Hub" : "TWAP",
        period,
        networks: filters.getAll("chain_id").join(", ") || "All",
        apps: filters.getAll("partner_id").join(", ") || "All",
        excluded_apps: data.missing,
        unit: noun,
        value_basis: hub ? "Reported swap input" : "Reported placement",
        overview_snapshot_utc: new Date(snapshot).toISOString(),
        total: current.count,
        apps_with_activity: current.apps,
        total_usd: value(current) ?? null,
        previous_count: period === "all" ? null : previous.count,
        previous_usd: period === "all" ? null : (value(previous) ?? null),
        previous_apps: period === "all" ? null : previous.apps,
      },
      rows: [...statuses].map(([key, entry]) => ({
        status: labels[key],
        count: entry.count,
        priced: entry.priced,
        usd: value(entry) ?? null,
      })),
    };
  }
  return (
    <section aria-label={title} className="min-w-0 space-y-2 sm:space-y-3">
      <div className="flex items-center justify-end gap-3">
        <h2 className="mr-auto text-sm font-semibold">{title}</h2>
        <ReportExport
          name={hub ? "liquidity-hub-summary" : "twap-summary"}
          label={"Export " + title}
          description={"All matching " + noun + " by outcome"}
          kind="Summary"
          disabled={loading || unavailable}
          snapshot={snapshot}
          buildReport={buildReport}
        />
      </div>
      {loading ? (
        <ProductActivitySkeleton hub={hub} />
      ) : unavailable ? (
        <p role="alert" className="rounded-xl bg-card p-4 text-sm">
          Activity unavailable. Refresh the overview to retry.
        </p>
      ) : (
        <>
          <ActivityMetrics
            days={period === "all" ? undefined : Number(period)}
            metrics={metrics.map((m) => {
              const format = (n?: number) =>
                n === undefined
                  ? "Unavailable"
                  : m.money
                    ? formatOrderUsd(n)
                    : n.toLocaleString();
              return {
                label: m.label,
                value: format(m.now),
                previous: m.before === undefined ? undefined : format(m.before),
                change: placementChange(m.now, m.before),
                note: m.note,
              };
            })}
          />
          <OutcomeDistribution
            hub={hub}
            rows={[...statuses].map(([key, entry]) => ({
              key,
              label: labels[key],
              count: entry.count,
              usd: entry.usd,
              priced: entry.priced,
              expanded: selected === key,
              toggle: () => setSelected(selected === key ? undefined : key),
              detail: selected === key && expanded && expanded.count > 0 && (
                <div className="bg-control-background px-5 py-3 text-sm">
                  <h3 className="font-medium">
                    {labels[selected]} · {noun} by app
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                    {[...expanded.partners]
                      .sort((a, b) => b[1] - a[1])
                      .map(([row, count]) => (
                        <Link
                          key={row.rowId}
                          prefetch={false}
                          className="text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                          href={
                            hub
                              ? tradingAppSwapsHref(row, query, snapshot) +
                                "&swap_status=" +
                                selected
                              : tradingAppActivityHref(
                                  row,
                                  query,
                                  undefined,
                                  selected as
                                    | "completed"
                                    | "active"
                                    | "expired"
                                    | "cancelled",
                                ) + "&view=orders"
                          }
                        >
                          {row.partnerName} · {count.toLocaleString()}
                        </Link>
                      ))}
                  </div>
                </div>
              ),
            }))}
          >
            {leading && (
              <Button
                variant="ghost"
                size="content"
                className="flex w-full flex-wrap justify-start gap-x-3 rounded-none px-3 sm:px-5 py-3 text-left text-sm"
                onClick={() => setSelected("failed")}
              >
                <span className="font-medium">
                  Most common reported failure
                </span>
                <span className="min-w-0 break-words">{leading[0]}</span>
                <span>
                  {leading[1]} of {statuses.get("failed")?.count} failed swaps
                </span>
                <span className="ml-auto text-link">
                  View failed swaps by app
                </span>
              </Button>
            )}
          </OutcomeDistribution>
        </>
      )}
    </section>
  );
}
