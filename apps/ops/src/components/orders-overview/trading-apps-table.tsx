"use client";

import { ProductActivity } from "./product-activity";
import { OrdersOverview } from "./orders-overview";
import { summarizeProduct } from "@/lib/product-activity";
import type { PlacementReport } from "@/lib/placement-report";
import type { ListOrder } from "@orbs/domain/twap/types";
import { ConfiguredFee } from "@/components/partners/configured-fee";
import { TableRow, TableHead, TableCell } from "@orbs/ui/controls/table";
import { useMemo, useId } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronDown,
  ExternalLink,
  SlidersHorizontal,
  Search,
} from "lucide-react";
import { Badge } from "@orbs/ui/controls/badge";
import { Input } from "@orbs/ui/controls/input";
import { Button } from "@orbs/ui/controls/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
} from "@orbs/ui/controls/dropdown-menu";
import { ProductFilters, PartnerProducts } from "./partner-integrations";
import {
  PRODUCTS,
  PRODUCT_KEYS,
  type ScopedPartnerIntegration,
} from "@/lib/partner-integrations";
import {
  OVERVIEW_STATUSES,
  type PartnerCard,
} from "@orbs/domain/twap/utils/orders-overview";
import { InlineSkeleton, TableSkeleton } from "@/components/loading-skeletons";
import { ContinuousTable } from "@/components/operations/continuous-table";
import { useLegacyTwap } from "@/hooks/use-legacy-twap";
import { useOrderNavigationScope } from "@/hooks/use-order-navigation-scope";
import type { OrderNavigationScope } from "@/lib/order-investigation";
import {
  additionalSpotStatuses,
  visibleAdditionalSpotStatuses,
  partnerActivitySummary,
  buildTradingAppRows,
  buildPartnerActivityRows,
  withTradingAppComparison,
  withSwapActivity,
  tradingAppSwapsHref,
  sortTradingAppRows,
  tradingAppActivityHref,
  type TradingAppSortKey,
} from "@/lib/trading-apps-table";
import {
  formatOrderDate,
  formatOrderUsd,
  formatShare,
} from "./overview-display";
import { formatHealthAge } from "@/lib/system-health";
import { placementChange } from "@/lib/placement-report";
import { TradingAppIdentity, TradingAppCount } from "./trading-app-cells";
import { ExportComparison } from "./export-comparison";

export function TradingAppsTable({
  orders,
  report,
  retrySpot,
  partnerCards,
  navigationScope,
  snapshot,
  previousPartnerCards,
  integrations,
  swapState,
  swapSnapshot = snapshot,
  historyUnavailable,
  hasSpotConfig,
}: {
  orders: ListOrder[];
  report: PlacementReport;
  retrySpot: () => void;
  partnerCards: PartnerCard[];
  navigationScope?: OrderNavigationScope;
  snapshot: number;
  previousPartnerCards?: PartnerCard[];
  integrations: ScopedPartnerIntegration[];
  historyUnavailable: boolean;
  swapSnapshot?: number;
  swapState: "available" | "unavailable" | "loading";
  hasSpotConfig: boolean;
}) {
  const search = useSearchParams(),
    id = useId();
  const locationScope = useOrderNavigationScope(),
    scope = navigationScope ?? locationScope;
  const text =
    search.get("app_search") ?? search.get("integration_search") ?? "";
  const product = PRODUCT_KEYS.find(
    (key) => key === search.get("integration_product"),
  );
  const coverage = product === "liquidityHub";
  const spotView = product === "spot";
  const showInternal = search.get("show_internal_partners") === "1";
  const includeInactive = search.get("show_inactive_partners") === "1";
  const orderView = product === "spot" || product === "twap";
  const allowed: TradingAppSortKey[] = coverage
    ? [
        "partnerName",
        "swapCount",
        "successfulSwaps",
        "pendingSwaps",
        "failedSwaps",
        "lastSwap",
      ]
    : orderView
      ? ["partnerName", "totalOrders", "completed", "active", "lastPlaced"]
      : ["partnerName", "lastActivity"];
  if (spotView) allowed.push("totalUsd", "failed", ...additionalSpotStatuses);
  const requestedSort = search.get("app_sort") as TradingAppSortKey;
  const key = allowed.includes(requestedSort)
    ? requestedSort
    : coverage
      ? "swapCount"
      : orderView
        ? "totalOrders"
        : "lastActivity";
  const direction =
    allowed.includes(requestedSort) && search.get("app_direction") === "asc"
      ? "asc"
      : "desc";
  const update = (values: Record<string, string | undefined>) => {
    const url = new URL(window.location.href);
    const next = url.searchParams;
    if ("app_search" in values) next.delete("integration_search");
    for (const [k, v] of Object.entries(values))
      if (v) next.set(k, v);
      else next.delete(k);
    next.delete("table_page_trading_app_comparison");
    next.delete("table_page_liquidity_hub_integrations");
    window.history.replaceState(null, "", url);
  };
  const activity = useLegacyTwap(integrations, scope.period);
  const rows = useMemo(
    () =>
      withTradingAppComparison(
        buildPartnerActivityRows(
          integrations,
          partnerCards,
          snapshot,
          activity,
        ),
        previousPartnerCards
          ? buildTradingAppRows(previousPartnerCards, snapshot)
          : undefined,
      ),
    [integrations, partnerCards, snapshot, previousPartnerCards, activity],
  );
  const twapSummary = useMemo(() => summarizeProduct(rows, "twap"), [rows]);
  const hubSummary = useMemo(
    () => summarizeProduct(rows, "liquidityHub"),
    [rows],
  );
  const allCards = [
    {
      key: "spot",
      label: "Spot orders opened",
      count: historyUnavailable
        ? "Unavailable"
        : report.current.orders.toLocaleString(),
    },
    {
      key: "twap",
      label: "TWAP orders opened",
      count: twapSummary.loading
        ? null
        : twapSummary.missing && !twapSummary.available
          ? "Unavailable"
          : twapSummary.current.count.toLocaleString(),
    },
    {
      key: "liquidityHub",
      label: "Liquidity Hub swaps initiated",
      count:
        swapState === "loading"
          ? null
          : swapState === "unavailable"
            ? "Unavailable"
            : hubSummary.current.count.toLocaleString(),
    },
  ];
  const matching = useMemo(() => {
    const term = text.trim().toLowerCase();
    return rows.filter(
      (row) =>
        !!row.integration?.products.length &&
        (showInternal || !row.integration?.internal) &&
        !row.partnerId.startsWith("adapter-") &&
        [row.partnerName, ...(row.integration?.aliases ?? [])].some((name) =>
          name.toLowerCase().includes(term),
        ),
    );
  }, [rows, text, showInternal]);
  const combinedRows = useMemo(
    () =>
      withSwapActivity(matching, swapState === "available").filter(
        (row) =>
          historyUnavailable ||
          includeInactive ||
          row.totalOrders > 0 ||
          (row.swapCount ?? 0) > 0,
      ),
    [matching, swapState, historyUnavailable, includeInactive],
  );
  const orderRows = useMemo(
    () =>
      matching.filter(
        (row) => historyUnavailable || includeInactive || row.totalOrders > 0,
      ),
    [matching, historyUnavailable, includeInactive],
  );
  const hubRows = useMemo(
    () =>
      withSwapActivity(
        matching.filter((row) => row.integration?.liquidityHub.length),
        swapState === "available",
      ).filter((row) => includeInactive || row.swapCount !== 0),
    [matching, swapState, includeInactive],
  );
  const sorted = useMemo(
    () =>
      sortTradingAppRows(
        coverage
          ? hubRows
          : product
            ? orderRows.filter((row) =>
                row.integration?.products.includes(PRODUCTS[product]),
              )
            : combinedRows,
        key,
        direction,
      ),
    [orderRows, combinedRows, hubRows, coverage, product, key, direction],
  );
  const extraStatuses = spotView ? visibleAdditionalSpotStatuses(sorted) : [];
  const metricColumns = spotView ? 5 + extraStatuses.length : 3;
  const params = new URLSearchParams(scope.query ?? search.toString());
  if (scope.period) params.set("period", scope.period);
  params.delete("chain_id");
  scope.chainIds?.forEach((chain) => params.append("chain_id", chain));
  const query = params.toString();
  const header = (sort: TradingAppSortKey, label: string) => (
    <TableHead
      key={sort}
      scope="col"
      className="text-left"
      aria-sort={
        sort === key
          ? direction === "asc"
            ? "ascending"
            : "descending"
          : undefined
      }
    >
      <Button
        variant="ghost"
        size="content"
        type="button"
        onClick={() =>
          update({
            app_sort: sort,
            app_direction:
              key === sort && direction === "desc" ? "asc" : "desc",
          })
        }
        className="inline-flex min-h-9 items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {label}
        {sort === key ? (
          direction === "asc" ? (
            <ArrowUp aria-hidden className="size-3 text-primary" />
          ) : (
            <ArrowDown aria-hidden className="size-3 text-primary" />
          )
        ) : (
          <ArrowUpDown aria-hidden className="size-3" />
        )}
      </Button>
    </TableHead>
  );
  const displayOptions = [
    {
      key: "show_internal_partners",
      label: "Show internal partners",
      checked: showInternal,
      defaultChecked: false,
    },
    {
      key: "show_inactive_partners",
      label: coverage
        ? "Include apps with no swaps"
        : product
          ? "Include apps with no orders"
          : "Include apps with no activity",
      checked: (!coverage && historyUnavailable) || includeInactive,
      defaultChecked: false,
      disabled: !coverage && historyUnavailable,
    },
  ];
  const enabledCount = displayOptions.filter((option) => option.checked).length;
  return (
    <div className="min-w-0 space-y-4">
      <ProductFilters
        active={product ?? "all"}
        rows={orderRows}
        allCount={combinedRows.length}
        hubCount={hubRows.length}
        onSelect={(value) => update({ integration_product: value })}
      />

      {!product ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {allCards.map((card) => (
            <Button
              variant="ghost"
              size="content"
              key={card.key}
              onClick={() => update({ integration_product: card.key })}
              className="block rounded-xl bg-card px-4 py-3 text-left hover:bg-control-hover"
            >
              <span className="block text-sm text-muted-foreground">
                {card.label}
              </span>
              <span className="mt-1 block text-xl font-semibold tabular-nums">
                {card.count ?? (
                  <InlineSkeleton
                    label={"Loading " + card.label}
                    className="h-6 w-20"
                  />
                )}
              </span>
            </Button>
          ))}
        </div>
      ) : spotView ? (
        historyUnavailable ? (
          <div role="alert" className="rounded-xl bg-destructive/10 p-5">
            Spot order history is unavailable.{" "}
            <Button variant="outline" onClick={retrySpot}>
              Try again
            </Button>
          </div>
        ) : (
          <OrdersOverview
            allOrders={orders}
            navigationScope={scope}
            report={report}
          />
        )
      ) : (
        <ProductActivity
          key={product}
          data={coverage ? hubSummary : twapSummary}
          hub={coverage}
          period={scope.period ?? "7"}
          query={query}
          snapshot={coverage ? swapSnapshot : snapshot}
          state={coverage ? swapState : undefined}
        />
      )}
      <section
        aria-label="Trading app comparison workspace"
        className="min-w-0 space-y-3 rounded-xl bg-card p-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">
            {coverage
              ? "Swaps by app"
              : product
                ? "Orders by app"
                : "Activity by app"}
          </h2>
          <div className="relative order-last w-full sm:order-none sm:w-64">
            <label htmlFor={`${id}-search`} className="sr-only">
              Search trading apps
            </label>
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              className="h-9 pl-9"
              id={`${id}-search`}
              type="search"
              name="app_search"
              autoComplete="off"
              spellCheck={false}
              placeholder="Search trading apps…"
              value={text}
              onChange={(event) => update({ app_search: event.target.value })}
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-9 gap-2 px-3 text-xs">
                <SlidersHorizontal aria-hidden className="size-4" />
                Display options
                {enabledCount > 0 && (
                  <span className="rounded bg-link/10 px-1.5 text-xs tabular-nums text-link">
                    {enabledCount}
                    <span className="sr-only"> enabled</span>
                  </span>
                )}
                <ChevronDown
                  aria-hidden
                  className="size-3.5 text-muted-foreground"
                />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={6}
              collisionPadding={12}
              className="w-72 max-w-[calc(100vw-1.5rem)] p-1.5"
            >
              {displayOptions.map((option) => (
                <DropdownMenuCheckboxItem
                  key={option.key}
                  checked={option.checked}
                  disabled={option.disabled}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(checked) =>
                    update({
                      [option.key]:
                        checked === option.defaultChecked
                          ? undefined
                          : checked
                            ? "1"
                            : "0",
                    })
                  }
                  className="min-h-10 cursor-pointer rounded-md text-xs focus:bg-control-hover data-[state=checked]:text-link"
                >
                  {option.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {(coverage || product === "twap" || !historyUnavailable) && (
            <ExportComparison
              disabled={
                (!orderView && swapState === "loading") ||
                (product === "twap" && !!twapSummary.loading)
              }
              coverage={coverage}
              common={!product}
              rows={sorted}
              query={query}
              snapshot={coverage ? swapSnapshot : snapshot}
              grouping="apps"
              search={text}
            />
          )}
        </div>
        {!orderView && swapState === "unavailable" && (
          <p role="status" className="text-xs text-muted-foreground">
            Liquidity Hub swap activity unavailable.
          </p>
        )}
        {!hasSpotConfig && (
          <p role="status" className="text-xs text-muted-foreground">
            Spot configuration is unavailable. Product assignments may be
            incomplete.
          </p>
        )}
        {sorted.length && !orderView ? (
          <ContinuousTable
            label={
              coverage ? "Liquidity Hub integrations" : "Trading app comparison"
            }
            items={sorted}
            itemKey={(row) => row.rowId}
            rowHref={(row) =>
              tradingAppActivityHref(
                row,
                query,
                coverage ? "liquidityHub" : undefined,
              )
            }
            minWidth={coverage ? 950 : 1090}
            defaultPageSize={50}
            header={
              <TableRow>
                {header("partnerName", "Trading app")}
                {!coverage && (
                  <>
                    <TableHead scope="col">Products</TableHead>
                    <TableHead scope="col">Configured fee</TableHead>
                    <TableHead scope="col">Website</TableHead>
                  </>
                )}
                {coverage && (
                  <>
                    <TableHead scope="col">Liquidity Hub fees</TableHead>
                    {header("swapCount", "Swaps")}
                    {header("successfulSwaps", "Successful")}
                    {header("pendingSwaps", "In progress")}
                    {header("failedSwaps", "Failed")}
                  </>
                )}
                {coverage
                  ? header("lastSwap", "Last swap")
                  : header("lastActivity", "Last activity by product")}
              </TableRow>
            }
            rowContent={(row) => {
              const last = row.lastSwap;
              const website = row.integration?.website;
              const summary = !coverage
                ? partnerActivitySummary(
                    row,
                    snapshot,
                    historyUnavailable,
                    swapState === "loading",
                  )
                : undefined;
              const missing =
                swapState === "loading" ? (
                  <InlineSkeleton label="Loading swaps" className="w-10" />
                ) : (
                  "N/A"
                );
              return (
                <>
                  <TableCell>
                    <TradingAppIdentity
                      row={row}
                      href={tradingAppActivityHref(
                        row,
                        query,
                        coverage ? "liquidityHub" : undefined,
                      )}
                    />
                  </TableCell>
                  {!coverage && (
                    <TableCell>
                      {row.integration && summary && (
                        <PartnerProducts
                          partner={row.integration}
                          entries={summary.entries}
                        />
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    <ConfiguredFee
                      partnerId={row.partnerId}
                      chainIds={scope.chainIds}
                      hubChains={row.integration?.liquidityHub}
                      product={coverage ? "liquidityHub" : undefined}
                    />
                  </TableCell>
                  {summary && (
                    <>
                      <TableCell>
                        {website ? (
                          <a
                            href={website}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={website}
                            className="inline-flex items-center gap-1.5 rounded-sm text-xs text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {new URL(website).host}
                            <ExternalLink aria-hidden className="size-3" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {summary.entries.length ? (
                          <div className="grid w-fit grid-cols-[auto_auto] items-center gap-x-4 gap-y-1">
                            {summary.entries.map((entry) => (
                              <div className="contents" key={entry.label}>
                                <span className="text-muted-foreground">
                                  {entry.label}
                                </span>
                                {entry.last ? (
                                  <Badge
                                    asChild
                                    variant="secondary"
                                    className="justify-self-end px-1.5 py-0 text-[11px] tabular-nums"
                                  >
                                    <time
                                      dateTime={new Date(
                                        entry.last,
                                      ).toISOString()}
                                      title={formatOrderDate(entry.last)}
                                    >
                                      {entry.last <= snapshot
                                        ? formatHealthAge(
                                            snapshot - entry.last,
                                          ) + " ago"
                                        : formatOrderDate(entry.last)}
                                    </time>
                                  </Badge>
                                ) : (
                                  <span className="text-right text-muted-foreground">
                                    {entry.loading ? (
                                      <InlineSkeleton
                                        label={
                                          "Loading " + entry.label + " activity"
                                        }
                                        className="w-16"
                                      />
                                    ) : entry.missing || entry.active ? (
                                      "N/A"
                                    ) : (
                                      <Badge
                                        variant="secondary"
                                        className="px-1.5 py-0 text-[11px] text-muted-foreground"
                                      >
                                        No activity
                                      </Badge>
                                    )}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </>
                  )}
                  {coverage && (
                    <>
                      <TableCell>
                        {row.swapCount ? (
                          <Link
                            className="text-link hover:underline"
                            href={tradingAppSwapsHref(row, query, swapSnapshot)}
                          >
                            {row.swapCount.toLocaleString()}
                          </Link>
                        ) : (
                          (row.swapCount ?? missing)
                        )}
                      </TableCell>
                      <TableCell>
                        {row.successfulSwaps?.toLocaleString() ?? missing}
                      </TableCell>
                      <TableCell>
                        {row.pendingSwaps?.toLocaleString() ?? missing}
                      </TableCell>
                      <TableCell>
                        {row.failedSwaps?.toLocaleString() ?? missing}
                      </TableCell>
                    </>
                  )}
                  {coverage && (
                    <TableCell className="text-xs">
                      {last ? (
                        <time
                          dateTime={new Date(last).toISOString()}
                          title={formatOrderDate(last)}
                        >
                          {last <= snapshot
                            ? `${formatHealthAge(snapshot - last)} ago`
                            : formatOrderDate(last)}
                        </time>
                      ) : swapState === "available" ? (
                        "—"
                      ) : (
                        missing
                      )}
                    </TableCell>
                  )}
                </>
              );
            }}
          />
        ) : sorted.length ? (
          <ContinuousTable
            label="Trading app comparison"
            items={sorted}
            itemKey={(row) => row.rowId}
            rowHref={(row) => tradingAppActivityHref(row, query)}
            defaultPageSize={50}
            minWidth={spotView ? 1170 + 120 * extraStatuses.length : 890}
            header={
              <TableRow>
                {header("partnerName", "Trading app")}
                <TableHead scope="col">Configured fee</TableHead>
                {header("totalOrders", "Orders placed")}
                {spotView && header("totalUsd", "Placed value (USD)")}
                {header("completed", "Completed")}
                {header("active", "Active")}
                {spotView && header("failed", "Failed")}
                {extraStatuses.map((status) =>
                  header(status, OVERVIEW_STATUSES[status].label),
                )}
                {header("lastPlaced", "Last order")}
              </TableRow>
            }
            rowContent={(row) => {
              const lastTime = row.lastPlaced;
              return (
                <>
                  <TableCell>
                    <TradingAppIdentity
                      row={row}
                      href={tradingAppActivityHref(row, query)}
                    />
                  </TableCell>
                  <TableCell>
                    <ConfiguredFee
                      partnerId={row.partnerId}
                      chainIds={scope.chainIds}
                      product={spotView ? "spot" : "twap"}
                    />
                  </TableCell>
                  {row.activityIssue === "loading" ? (
                    Array.from({ length: metricColumns }, (_, i) => (
                      <TableCell key={i}>
                        <InlineSkeleton
                          label="Loading TWAP orders"
                          className="w-12"
                        />
                      </TableCell>
                    ))
                  ) : row.activityIssue ||
                    (historyUnavailable &&
                      !row.legacy &&
                      !row.activityIssue) ? (
                    <TableCell
                      colSpan={metricColumns}
                      className="text-muted-foreground"
                    >
                      {row.activityIssue === "unsupported"
                        ? "No order source"
                        : row.activityIssue === "unavailable"
                          ? "TWAP order history unavailable"
                          : "Order history unavailable"}
                    </TableCell>
                  ) : (
                    <>
                      <TableCell className="text-left">
                        <TradingAppCount row={row} query={query} />
                        {row.previousOrders !== undefined &&
                          (row.totalOrders > 0 || row.previousOrders > 0) && (
                            <p className="text-xs text-muted-foreground">
                              {placementChange(
                                row.totalOrders,
                                row.previousOrders,
                              )}{" "}
                              vs previous period (
                              {row.previousOrders.toLocaleString()})
                            </p>
                          )}
                      </TableCell>
                      {spotView && (
                        <TableCell
                          className="text-left"
                          title={`${row.pricedOrders} of ${row.totalOrders} orders report USD`}
                        >
                          {row.pricedOrders || !row.totalOrders
                            ? formatOrderUsd(row.totalUsd)
                            : "Unavailable"}
                        </TableCell>
                      )}
                      <TableCell className="text-left">
                        <TradingAppCount
                          row={row}
                          query={query}
                          status="completed"
                        />
                        {row.totalOrders > 0 && (
                          <p className="text-xs text-muted-foreground">
                            {formatShare(
                              row.legacy?.outcomes.completed ??
                                row.groups.completed.length,
                              row.totalOrders,
                            )}{" "}
                            of placed
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-left">
                        <TradingAppCount
                          row={row}
                          query={query}
                          status="active"
                        />
                      </TableCell>
                      {spotView && (
                        <TableCell className="text-left">
                          <TradingAppCount
                            row={row}
                            query={query}
                            status="failed"
                          />
                        </TableCell>
                      )}
                      {extraStatuses.map((status) => (
                        <TableCell key={status} className="text-left">
                          <TradingAppCount
                            row={row}
                            query={query}
                            status={status}
                          />
                        </TableCell>
                      ))}
                    </>
                  )}
                  <TableCell className="text-left text-xs">
                    {row.activityIssue === "loading" ? (
                      <InlineSkeleton
                        label="Loading last order"
                        className="w-16"
                      />
                    ) : lastTime === undefined ? (
                      row.totalOrders ? (
                        "Not reported"
                      ) : (
                        "-"
                      )
                    ) : (
                      <time
                        dateTime={new Date(lastTime).toISOString()}
                        title={`${formatOrderDate(lastTime)} · ${Intl.DateTimeFormat().resolvedOptions().timeZone}`}
                      >
                        {lastTime <= snapshot
                          ? `${formatHealthAge(snapshot - lastTime)} ago`
                          : formatOrderDate(lastTime)}
                      </time>
                    )}
                  </TableCell>
                </>
              );
            }}
          />
        ) : (!orderView && swapState === "loading") ||
          (!coverage &&
            !spotView &&
            matching.some((row) => row.activityIssue === "loading")) ? (
          <TableSkeleton
            label="Loading trading app activity"
            columns={coverage ? 7 : orderView ? metricColumns + 3 : 5}
          />
        ) : (
          <div className="py-8 text-center">
            <p className="font-medium">No apps match these filters</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Try another app name or adjust the filters.
            </p>
            {text && (
              <Button
                className="mt-3"
                variant="outline"
                onClick={() => update({ app_search: undefined })}
              >
                Clear search
              </Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
