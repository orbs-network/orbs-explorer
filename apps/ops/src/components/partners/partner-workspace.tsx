"use client";

import { getSpotOrderCategory } from "@orbs/domain/twap/order-category";
import { useEffect, useId, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { getChainLogo, getChainName } from "@orbs/domain/utils/utils";
import { useSpotConfig } from "@orbs/domain/twap/hooks/use-spot-config";
import { Button } from "@orbs/ui/controls/button";
import {
  InlineSkeleton,
  OrderDetailSkeleton,
  PartnerOverviewSkeleton,
  TableSkeleton,
} from "@/components/loading-skeletons";
import { OrderFilters } from "@/components/order-filters";
import { Page } from "@/components/page";
import { BackButton } from "@/components/back-button";
import { usePartnerProducts } from "@/hooks/use-partner-products";
import { useLiquidityHubPartners } from "@/hooks/use-liquidity-hub-partners";
import {
  buildPartnerIntegrations,
  scopePartnerIntegrations,
  PRODUCTS,
  PRODUCT_KEYS,
} from "@/lib/partner-integrations";
import { PartnerViewTabs } from "./partner-view-tabs";
import { OperationsDataProvider } from "@/components/operations/operations-view";
import { useOrderScope } from "@/hooks/use-order-scope";
import { useSpotOverview } from "@/hooks/use-spot-overview";
import { useInvestigationFilters } from "@/hooks/use-investigation-filters";
import { buildSpotOverview } from "@/lib/overview-data";
import {
  partnerSectionHref,
  getPartnerView,
  globalScopeHref,
  partnerHref,
  legacyPartnerOrdersHref,
  partnerScopeSearch,
  resolvePartnerId,
  type PartnerSection,
} from "@/lib/partner-navigation";

const PartnerOverview = dynamic(
  () => import("./partner-overview").then((module) => module.PartnerOverview),
  { loading: PartnerOverviewSkeleton },
);
const PartnerOrders = dynamic(
  () => import("./partner-orders").then((module) => module.PartnerOrders),
  { loading: () => <TableSkeleton label="Loading partner orders" /> },
);
const PartnerOrderDetail = dynamic(
  () =>
    import("../investigation/order-detail").then(
      (module) => module.OrderDetail,
    ),
  { loading: OrderDetailSkeleton },
);

const PartnerProductActivity = dynamic(
  () =>
    import("./partner-product-activity").then(
      (module) => module.PartnerProductActivity,
    ),
  { loading: PartnerOverviewSkeleton },
);

export function PartnerWorkspace({
  partnerId: requestedId,
}: {
  partnerId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryScope = useOrderScope();
  const selectId = useId();
  const search = searchParams.toString();
  const { data: partnerConfig, isPending: configPending } = useSpotConfig();
  const requestedScope = partnerScopeSearch(
    resolvePartnerId(requestedId),
    search,
  );
  const partnerId = resolvePartnerId(
    requestedId,
    partnerConfig,
    requestedScope.getAll("chain_id"),
  );
  const orderHash = searchParams.get("order_hash");
  const report = usePartnerProducts(orderHash === null);
  const hub = useLiquidityHubPartners(orderHash === null);
  const integration = useMemo(() => {
    const evidence = report.data;
    const catalog = buildPartnerIntegrations(
      partnerConfig ?? null,
      [],
      [],
      evidence?.products,
      [],
      evidence?.versions,
      hub.data,
      evidence?.swapModulePartners,
      evidence?.features,
    );
    return scopePartnerIntegrations(catalog.rows, [partnerId], [])[0];
  }, [partnerConfig, report.data, hub.data, partnerId]);
  const pending = report.isPending || configPending || hub.isPending;
  const products = PRODUCT_KEYS.filter(
    (key) =>
      integration?.products.includes(PRODUCTS[key]) ||
      (key === "spot" && partnerId.startsWith("adapter-")),
  );
  const product = searchParams.get("product");
  const requested =
    getPartnerView(searchParams.get("view")) === "orders" ||
    searchParams.has("order_status")
      ? (product ?? "spot")
      : "overview";
  const section: PartnerSection =
    products.find((key) => key === requested) ?? "overview";
  const view = section === "overview" ? "overview" : "orders";
  const showSpot =
    section === "spot" || (section === "overview" && products.includes("spot"));
  const sectionHref = (params: string | URLSearchParams, networks?: string[]) =>
    partnerSectionHref(partnerId, params, section, networks);
  const orderSource = searchParams.get("source");
  const source =
    orderSource === "v1" || orderSource === "v2" ? orderSource : undefined;
  useEffect(() => {
    const legacy = legacyPartnerOrdersHref(partnerId, search);
    if (legacy) {
      router.replace(legacy, { scroll: false });
    } else if (
      ["markets", "routes", "tokens"].includes(
        new URLSearchParams(search).get("view") ?? "",
      )
    ) {
      router.replace(partnerHref(partnerId, search, "overview"), {
        scroll: false,
      });
    } else if (
      (requestedId.toLowerCase().startsWith("adapter-") &&
        partnerId !== requestedId.toLowerCase()) ||
      new URLSearchParams(search).has("partner_id")
    ) {
      // Clean old bookmarks without dropping applied order filters or paging.
      const params = new URLSearchParams(search);
      params.delete("partner_id");
      router.replace(
        `/partners/${encodeURIComponent(partnerId)}${params.size ? `?${params}` : ""}`,
        { scroll: false },
      );
    }
  }, [partnerId, requestedId, router, search, view]);
  const normalized = useMemo(
    () => partnerScopeSearch(partnerId, search),
    [partnerId, search],
  );
  const chainIds = useMemo(() => normalized.getAll("chain_id"), [normalized]);
  const partnerIds = useMemo(() => [partnerId], [partnerId]);
  const scope: ReturnType<typeof useOrderScope> = {
    ...queryScope,
    chainIds,
    partnerIds,
    key: `${queryScope.period}:${chainIds.join(",")}:${partnerId}`,
    setPeriod: (period) => {
      const params = new URLSearchParams(normalized);
      if (period) params.set("period", period);
      else params.delete("period");
      router.push(sectionHref(params), { scroll: false });
    },
    setChains: (networks) =>
      router.push(sectionHref(search, networks), {
        scroll: false,
      }),
    setPartners: (partners) => {
      if (partners[0]) router.push(partnerHref(partners[0], search, view));
    },
    applyFilters: (selection, extra = {}) => {
      const params = new URLSearchParams(normalized);
      params.set("period", selection.period);
      const href = sectionHref(params, selection.chainIds);
      const [pathname, query] = href.split("?");
      const next = new URLSearchParams(query);
      next.delete("table_page_order_investigation_results");
      for (const [key, value] of Object.entries(extra)) {
        if (value === undefined) next.delete(key);
        else next.set(key, value);
      }
      router.push(`${pathname}?${next.toString()}`, { scroll: false });
    },
    reset: () => router.push(sectionHref(""), { scroll: false }),
  };
  const { filters } = useInvestigationFilters();
  const data = useSpotOverview({
    ...scope,
    loadTokenMetadata: section === "spot",
    filters: section === "spot" ? filters : undefined,
    enabled: orderHash === null && (showSpot || !products.length),
  });
  // Identity and network choices cover this partner's catalog/retrieved history, even
  // when the selected period or networks contain no matching orders.
  const catalog = useMemo(
    () =>
      buildSpotOverview({
        allOrders: data.allOrders,
        config: data.config,
        updatedAt: data.updatedAt,
        partnerIds,
      }),
    [data.allOrders, data.config, data.updatedAt, partnerIds],
  );
  const identity = catalog.partnerOptions.find(
    (option) => option.value === partnerId,
  );
  const identityLoading =
    (data.isCatalogLoading || pending) && !identity && !integration;
  const partnerName = integration?.name ?? identity?.label ?? partnerId;
  const spotNetworks =
    catalog.partnerCards
      .find((card) => card.partnerId === partnerId)
      ?.chains.map((network) => network.chainId) ?? [];
  const networks = new Set(
    (section === "overview" ? products : [section]).flatMap((key) => [
      ...(integration?.[key] ?? []),
      ...(key === "spot" ? spotNetworks : []),
    ]),
  );
  const networkOptions = [...networks].map((chainId) => ({
    value: String(chainId),
    chainId,
    label: getChainName(chainId) ?? String(chainId),
    logo: getChainLogo(chainId),
  }));
  const activities = products.map((key) =>
    key !== "spot" && (section === "overview" || section === key) ? (
      <PartnerProductActivity
        key={key}
        partnerId={partnerId}
        website={integration?.website}
        product={key}
        overview={section === "overview"}
      />
    ) : null,
  );
  return (
    <Page>
      <div className="space-y-3 sm:space-y-4">
        {orderHash === null && (
          <nav aria-label="Partner navigation">
            <BackButton
              label="Spot"
              fallbackHref={globalScopeHref("/spot", search, partnerId)}
            />
          </nav>
        )}
        {orderHash === null && (
          <h1 className="min-w-0 break-words text-xl font-semibold tracking-tight">
            {identityLoading ? (
              <InlineSkeleton
                label="Loading trading app"
                className="h-6 w-28"
              />
            ) : (
              partnerName
            )}
          </h1>
        )}
        {orderHash !== null ? (
          <PartnerOrderDetail
            key={`${partnerId}:${orderHash}:${source ?? "all"}`}
            hash={orderHash}
            source={source}
          />
        ) : (
          <PartnerViewTabs
            partnerId={partnerId}
            search={search}
            section={section}
            products={products}
            controls={
              <OrderFilters
                periodLabel={
                  section === "liquidityHub"
                    ? "Swap period"
                    : section === "overview"
                      ? "Reporting period"
                      : "Order period"
                }
                isLoading={data.isLoading || pending}
                scope={scope}
                networkOptions={networkOptions}
                partnerOptions={catalog.partnerOptions}
                partner={{ id: partnerId, label: partnerName }}
                orderTypes={
                  section === "spot"
                    ? [
                        ...new Set(
                          data.orders.map(
                            (order) =>
                              getSpotOrderCategory(order) || "unreported",
                          ),
                        ),
                      ].sort()
                    : undefined
                }
              />
            }
          >
            <div className="min-w-0 space-y-4">
              {data.warnings.map((warning) => (
                <p
                  key={warning}
                  role="status"
                  className="rounded-[8px] bg-warning-surface p-3 text-sm"
                >
                  {warning}
                </p>
              ))}
              {(hub.isError || report.isError) && (
                <p role="status" className="text-sm text-muted-foreground">
                  Some product information is unavailable.{" "}
                  <Button
                    variant="link"
                    size="content"
                    onClick={() => {
                      if (hub.isError) void hub.refetch();
                      if (report.isError) void report.refetch();
                    }}
                  >
                    Retry
                  </Button>
                </p>
              )}
              {pending ? (
                <PartnerOverviewSkeleton />
              ) : !showSpot && products.length ? (
                activities
              ) : data.isLoading ? (
                view === "orders" ? (
                  <TableSkeleton label="Loading partner orders" />
                ) : (
                  <PartnerOverviewSkeleton />
                )
              ) : data.isError ? (
                <>
                  {activities}
                  <div
                    role="alert"
                    className="rounded-[12px] bg-destructive/10 p-5"
                  >
                    <h2 className="font-semibold">
                      Partner activity is unavailable
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                      The complete order snapshot could not be loaded.
                    </p>
                    <Button
                      className="mt-3"
                      variant="outline"
                      onClick={data.retry}
                    >
                      Try again
                    </Button>
                  </div>
                </>
              ) : !products.length ? (
                <section
                  aria-labelledby={`${selectId}-missing`}
                  className="rounded-[12px] bg-muted/40 p-8 text-center"
                >
                  <h2 id={`${selectId}-missing`} className="font-medium">
                    {identity ? "No confirmed products" : "Partner not found"}
                  </h2>
                  <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
                    No supported products were found for this partner in the
                    current configuration or activity logs.
                  </p>
                </section>
              ) : (
                <OperationsDataProvider
                  key={`${scope.key}:${view}`}
                  data={data}
                  scope={scope}
                  scopeLabel={`${partnerName} · reporting period and selected networks`}
                >
                  <section
                    aria-label={`${section === "spot" ? "Spot orders" : "Overview"} for ${partnerName}`}
                    className="space-y-4"
                  >
                    {section === "spot" ? (
                      <PartnerOrders />
                    ) : (
                      <PartnerOverview
                        partnerId={partnerId}
                        website={integration?.website}
                      >
                        {activities}
                      </PartnerOverview>
                    )}
                  </section>
                </OperationsDataProvider>
              )}
            </div>
          </PartnerViewTabs>
        )}
      </div>
    </Page>
  );
}
