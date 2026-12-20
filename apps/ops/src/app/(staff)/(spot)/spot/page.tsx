"use client";
import { HistoryWait } from "@/components/history-wait";

import { useQueryClient } from "@tanstack/react-query";
import { usePartnerProducts } from "@/hooks/use-partner-products";
import { useMemo } from "react";
import { RefreshCw } from "lucide-react";
import {
  useLiquidityHubPartners,
  useSwapActivity,
} from "@/hooks/use-liquidity-hub-partners";
import { useOrderScope } from "@/hooks/use-order-scope";
import { OrderFilters } from "@/components/order-filters";
import { Page } from "@/components/page";
import { Button } from "@orbs/ui/controls/button";
import { useSpotOverview } from "@/hooks/use-spot-overview";
import {
  buildPartnerIntegrations,
  scopePartnerIntegrations,
} from "@/lib/partner-integrations";
import { TradingAppsTable } from "@/components/orders-overview/trading-apps-table";

import { OperationsDataProvider } from "@/components/operations/operations-view";
import { SnapshotFreshness } from "@/components/operations/snapshot-freshness";
import { buildPlacementReport } from "@/lib/placement-report";
import {
  OverviewSkeleton,
  InlineSkeleton,
} from "@/components/loading-skeletons";

export default function TwapOverviewPage() {
  const scope = useOrderScope();
  const { key: scopeKey } = scope;
  const overview = useSpotOverview({
    ...scope,
    loadTokenMetadata: false,
    includePreviousPeriod: true,
  });
  const queryClient = useQueryClient();
  const products = usePartnerProducts();
  const hub = useLiquidityHubPartners();
  const swaps = useSwapActivity(
    scope.period,
    overview.updatedAt || (overview.isError ? hub.dataUpdatedAt : 0),
  );
  const integrations = useMemo(
    () =>
      buildPartnerIntegrations(
        overview.config,
        overview.partnerOptions,
        overview.networkOptions,
        products.data?.products,
        overview.partnerCards,
        products.data?.versions,
        hub.data,
        products.data?.swapModulePartners,
        products.data?.features,
        swaps.data?.activity,
      ),
    [
      overview.config,
      overview.partnerOptions,
      overview.networkOptions,
      products.data,
      hub.data,
      overview.partnerCards,
      swaps.data,
    ],
  );
  const scopedPartners = useMemo(
    () =>
      scopePartnerIntegrations(
        integrations.rows,
        overview.selectedPartnerIds,
        scope.chainIds,
      ),
    [integrations.rows, overview.selectedPartnerIds, scope.chainIds],
  );
  const { isLoading, isError, partnerCards, orders, warnings } = overview;
  const initialLoad =
    isLoading ||
    (products.isPending && !products.isFetched) ||
    (hub.isPending && !hub.isFetched);
  const report = useMemo(
    () =>
      buildPlacementReport({
        allOrders: overview.allOrders,
        config: overview.config,
        updatedAt: overview.updatedAt,
        days: scope.days,
        chainIds: scope.chainIds,
        partnerIds: scope.partnerIds,
        currentCards: partnerCards,
      }),
    [
      overview.allOrders,
      overview.config,
      overview.updatedAt,
      scope.days,
      scope.chainIds,
      scope.partnerIds,
      partnerCards,
    ],
  );
  return (
    <Page>
      <OperationsDataProvider data={overview} scope={scope}>
        <div className="space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
              Overview
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              {isLoading ? (
                <InlineSkeleton label="Loading snapshot" className="w-28" />
              ) : (
                overview.updatedAt > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <SnapshotFreshness
                      updatedAt={overview.updatedAt}
                      failed={overview.isRefreshError}
                    />
                  </div>
                )
              )}
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                disabled={overview.isRefreshing}
                onClick={() => {
                  overview.refresh();
                  void hub.refetch();
                  if (swaps.isEnabled) void swaps.refetch();
                  void queryClient.invalidateQueries({
                    queryKey: ["legacy-twap"],
                  });
                }}
                aria-label="Refresh overview"
              >
                <RefreshCw aria-hidden className="size-3.5" />
              </Button>
            </div>
          </header>
          <OrderFilters
            isLoading={isLoading}
            scope={scope}
            networkOptions={integrations.networkOptions}
            partnerOptions={integrations.partnerOptions}
          />
          {initialLoad && (
            <>
              <HistoryWait />
              <OverviewSkeleton
                product={new URLSearchParams(scope.query).get(
                  "integration_product",
                )}
              />
            </>
          )}
          {warnings.map((warning) => (
            <p
              key={warning}
              role="status"
              className="rounded-lg bg-warning-surface p-3 text-sm text-foreground"
            >
              {warning}
            </p>
          ))}
          {hub.isError && (
            <p role="status" className="text-sm text-muted-foreground">
              Liquidity Hub server logs unavailable. Partner coverage could not
              be refreshed.
            </p>
          )}
          {products.isError && (
            <p role="status" className="text-sm text-muted-foreground">
              Product logs unavailable. Showing deployment catalog assignments.
            </p>
          )}
          {!initialLoad && (
            <section aria-label="Trading app activity">
              <TradingAppsTable
                key={`apps:${scopeKey}`}
                partnerCards={partnerCards}
                report={report}
                orders={orders}
                retrySpot={overview.retry}
                integrations={scopedPartners}
                swapState={
                  hub.isError && !hub.data
                    ? "unavailable"
                    : swaps.data
                      ? "available"
                      : swaps.isError || !swaps.isEnabled
                        ? "unavailable"
                        : "loading"
                }
                swapSnapshot={swaps.data?.end}
                historyUnavailable={isError}
                hasSpotConfig={Boolean(overview.config?.["*"])}
                snapshot={overview.updatedAt || hub.dataUpdatedAt}
                navigationScope={scope}
                previousPartnerCards={report.previousCards}
              />
            </section>
          )}
        </div>
      </OperationsDataProvider>
    </Page>
  );
}
