"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  groupOverviewOrders,
  OVERVIEW_STATUSES,
  type OverviewOrderStatus,
  getOrderValueUsd,
} from "@orbs/domain/twap/utils/orders-overview";
import type { ListOrder } from "@orbs/domain/twap/types";
import { OutcomeDistribution } from "./outcome-distribution";
import { formatOrderUsd } from "./overview-display";
import { ExportOrders } from "./export-orders";
import { failureGroups } from "@/lib/failure-groups";
import { reportedNumber } from "@/lib/order-diagnostics";
import {
  ordersScopeHref,
  type OrderNavigationScope,
} from "@/lib/order-investigation";
import { placementChange, type PlacementReport } from "@/lib/placement-report";
import { orderPeriodDuration } from "@/lib/order-period";

const hasReportedUsd = (orders: ListOrder[]) =>
  !orders.length ||
  orders.some((order) => reportedNumber(order.totalUSDAmount) !== undefined);

export function OrdersOverview({
  allOrders,
  navigationScope,
  report,
}: {
  allOrders: ListOrder[];
  navigationScope: OrderNavigationScope;
  report?: PlacementReport;
}) {
  // Match the displayed cohort without carrying hidden Orders-only filters.
  const scope = {
    period: navigationScope.period,
    chainIds: navigationScope.chainIds,
    partnerIds: navigationScope.partnerIds,
  };
  const groups = useMemo(() => groupOverviewOrders(allOrders), [allOrders]);
  const leading = useMemo(
    () => failureGroups(groups.failed)[0],
    [groups.failed],
  );
  const patterns = new URLSearchParams(ordersScopeHref(scope).split("?")[1]);
  patterns.set("performance_view", "failures");
  const statuses: OverviewOrderStatus[] = [
    "failed",
    "active",
    "completed",
    "partial",
    "cancelled",
    "expired",
    ...(groups.unknown.length ? ["unknown" as const] : []),
  ];
  const totalValue = allOrders.reduce(
    (sum, order) => sum + getOrderValueUsd(order),
    0,
  );
  return (
    <section
      aria-label="Spot placement summary"
      className="space-y-2 sm:space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          {report ? (
            <h2 className="text-sm font-semibold">Spot placement activity</h2>
          ) : (
            <>
              <Link
                href={ordersScopeHref(scope)}
                prefetch={false}
                className="rounded text-left text-base font-semibold hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="View all orders in this view"
              >
                {allOrders.length.toLocaleString()}{" "}
                {allOrders.length === 1 ? "order" : "orders"}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  in this view
                </span>
              </Link>
              <p className="text-xs text-muted-foreground">
                Placed value{" "}
                <strong
                  className="ml-1 font-semibold text-foreground tabular-nums"
                  title={`${allOrders.filter((order) => reportedNumber(order.totalUSDAmount) !== undefined).length}/${allOrders.length} orders report USD. ${
                    hasReportedUsd(allOrders)
                      ? new Intl.NumberFormat(undefined, {
                          style: "currency",
                          currency: "USD",
                        }).format(totalValue)
                      : "Placed value unavailable."
                  }`}
                >
                  {hasReportedUsd(allOrders) ? formatOrderUsd(totalValue) : "—"}
                </strong>
              </p>
            </>
          )}
        </div>
        <ExportOrders orders={allOrders} snapshotAt={report?.end} />
      </div>
      {report && (
        <ActivityMetrics
          days={report.previous ? report.days : undefined}
          metrics={[
            {
              label: "Orders opened",
              value: report.current.orders.toLocaleString(),
              change: placementChange(
                report.current.orders,
                report.previous?.orders,
              ),
              previous: report.previous?.orders.toLocaleString(),
              href: ordersScopeHref(scope),
            },
            {
              label: "Placed value (USD)",
              value:
                report.current.placedUsd === undefined
                  ? "Unavailable"
                  : formatOrderUsd(report.current.placedUsd),
              change: placementChange(
                report.current.placedUsd,
                report.previous?.placedUsd,
              ),
              previous:
                report.previous?.placedUsd === undefined
                  ? undefined
                  : formatOrderUsd(report.previous.placedUsd),
              // Coverage only matters when some orders are missing a USD value.
              note:
                report.current.pricedOrders < report.current.orders
                  ? `${report.current.orders - report.current.pricedOrders} orders without a USD value`
                  : undefined,
            },
            {
              label: "Apps with orders",
              value: report.current.apps.toLocaleString(),
              change: placementChange(
                report.current.apps,
                report.previous?.apps,
              ),
              previous: report.previous?.apps.toLocaleString(),
            },
          ]}
        />
      )}
      <OutcomeDistribution
        rows={statuses.map((key) => {
          const orders = groups[key];
          return {
            key,
            label: OVERVIEW_STATUSES[key].label,
            count: orders.length,
            usd: orders.reduce(
              (sum, order) => sum + getOrderValueUsd(order),
              0,
            ),
            priced: orders.filter(
              (order) => reportedNumber(order.totalUSDAmount) !== undefined,
            ).length,
            href: ordersScopeHref({
              ...scope,
              query: new URLSearchParams({ order_status: key }).toString(),
            }),
          };
        })}
      >
        {report && leading && (
          <Link
            href={"/performance?" + patterns}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-3 text-sm sm:px-5 hover:bg-control-hover focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="font-medium">Most common failure</span>
            <span className="min-w-0 break-words text-muted-foreground">
              {leading.reason}
            </span>
            <span className="tabular-nums">
              {leading.orders.length} of {groups.failed.length} failed orders
            </span>
            <span className="ml-auto text-link">Inspect patterns →</span>
          </Link>
        )}
      </OutcomeDistribution>
    </section>
  );
}

export function ActivityMetrics({
  days,
  metrics,
}: {
  days?: number;
  metrics: {
    label: string;
    value: string;
    previous?: string;
    change: string;
    href?: string;
    note?: string;
  }[];
}) {
  return (
    <dl className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3 sm:gap-3">
      {metrics.map((metric) => (
        <div
          key={metric.label}
          className="min-w-0 rounded-xl bg-card px-3 py-3 sm:px-4 sm:py-3.5"
        >
          <dt className="text-xs text-muted-foreground">{metric.label}</dt>
          <dd className="mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl">
            {metric.href ? (
              <Link
                href={metric.href}
                prefetch={false}
                className="rounded hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {metric.value}
              </Link>
            ) : (
              metric.value
            )}
          </dd>
          {days && (
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {metric.change}
              </span>
              {/* Phones keep the change; the comparison detail needs more room. */}
              <span className="hidden sm:inline">
                {" "}
                vs previous {orderPeriodDuration(days)}
                {metric.previous ? ` (${metric.previous})` : ""}
              </span>
            </p>
          )}
          {metric.note && (
            <p className="mt-1 text-xs text-muted-foreground">{metric.note}</p>
          )}
        </div>
      ))}
    </dl>
  );
}
