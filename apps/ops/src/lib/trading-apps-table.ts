import { getSpotOrderCategory } from "@orbs/domain/twap/order-category";
import type { LegacyActivity } from "./legacy-twap-activity";
import {
  PRODUCTS,
  type ScopedPartnerIntegration,
} from "./partner-integrations";
import type { ListOrder } from "@orbs/domain/twap/types";
import {
  OVERVIEW_STATUSES,
  getOrderValueUsd,
  groupOverviewOrders,
  type OverviewOrderStatus,
  type PartnerCard,
  type PartnerChainEntry,
} from "@orbs/domain/twap/utils/orders-overview";
import { hasLastExecutionError, reportedNumber } from "./order-diagnostics";
import { deadlineTime, placementTime } from "./execution-analytics";
import { partnerHref, partnerScopeSearch } from "./partner-navigation";

export type TradingAppRow = {
  rowId: string;
  partnerId: string;
  partnerName: string;
  integration?: ScopedPartnerIntegration;
  legacy?: LegacyActivity;
  activityIssue?: "loading" | "unavailable" | "unsupported";
  /** Present only when the row represents one app/network cohort. */
  chainId?: number;
  chainName?: string;
  chains: PartnerChainEntry[];
  orders: ListOrder[];
  groups: Record<OverviewOrderStatus, ListOrder[]>;
  totalOrders: number;
  totalUsd: number;
  pricedOrders: number;
  /** Terminal failed orders / all orders in this row, on a 0–1 scale. */
  failedRate?: number;
  activePastDeadline: number;
  activeLatestErrors: number;
  /** Latest placement time; the list API does not expose an update timestamp. */
  lastPlaced?: number;
  spotSwapCount: number;
  lastSpotSwap?: number;
  lastSpotOrder?: number;
  /** Liquidity Hub server events, separate from Order Sink placements. */
  swapCount?: number;
  pendingSwaps?: number;
  successfulSwaps?: number;
  failedSwaps?: number;
  lastSwap?: number;
  lastActivity?: number;
  previousOrders?: number;
  orderChange?: number;
};

export type TradingAppSortKey =
  | "partnerName"
  | "chainName"
  | "totalOrders"
  | "totalUsd"
  | "failedRate"
  | "needsAttention"
  | "pendingSwaps"
  | "successfulSwaps"
  | "failedSwaps"
  | "lastSwap"
  | "swapCount"
  | "lastActivity"
  | "lastPlaced"
  | "orderChange"
  | OverviewOrderStatus;
export type TradingAppSortDirection = "asc" | "desc";
export type TradingAppGrouping = "apps" | "networks";
export type TradingAppColumns = "compact" | "detailed" | "business";
export const TRADING_APP_COLUMNS_STORAGE_KEY =
  "orbs-ops-trading-app-columns-v1";

export function parseTradingAppColumns(
  value: string | null,
): TradingAppColumns {
  return value === "detailed" || value === "business" ? value : "compact";
}

/** Unknown adapters must not resolve to a known app on a different network. */
export function tradingAppPartnerHref(
  row: Pick<TradingAppRow, "partnerId" | "chains" | "chainId">,
  query: string,
  chainIdOverride?: number,
): string {
  return partnerHref(
    row.partnerId,
    query,
    undefined,
    rowChainIds(row, chainIdOverride),
  );
}

export function tradingAppActivityHref(
  row: TradingAppRow,
  query: string,
  product?: "liquidityHub",
  status?: OverviewOrderStatus,
) {
  const integration = row.integration;
  const source =
    product ??
    (integration?.twap.length
      ? "twap"
      : integration?.liquidityHub.length &&
          !integration.products.includes(PRODUCTS.spot) &&
          !row.chains.length
        ? "liquidityHub"
        : undefined);
  if (!source || !integration) return tradingAppPartnerHref(row, query);
  const params = partnerScopeSearch(
    row.partnerId,
    query,
    integration[source].map(String),
  );
  params.delete("partner_id");
  params.set("product", source);
  if (status) params.set("order_status", status);
  return `/partners/${encodeURIComponent(row.partnerId)}?${params}`;
}

export function withSwapActivity(rows: TradingAppRow[], available: boolean) {
  return rows.map((row) => {
    const entries = row.integration?.products.includes(PRODUCTS.liquidityHub)
      ? row.integration.swapActivity
      : [];
    const sum = (key: "count" | "pending" | "successful" | "failed") =>
      available
        ? entries.reduce((total, entry) => total + entry[key], 0)
        : undefined;
    const lastSwap = available
      ? Math.max(0, ...entries.map((entry) => entry.last)) || undefined
      : undefined;
    return {
      ...row,
      swapCount: sum("count"),
      pendingSwaps: sum("pending"),
      successfulSwaps: sum("successful"),
      failedSwaps: sum("failed"),
      lastSwap,
      lastActivity: Math.max(row.lastPlaced ?? 0, lastSwap ?? 0) || undefined,
    };
  });
}

/** Spot orders and Spot swap share one product tab. Attribute each swap only once. */
export function partnerActivitySummary(
  row: TradingAppRow,
  snapshot: number,
  historyUnavailable = false,
  swapsLoading = false,
) {
  const products = row.integration?.products ?? [];
  const features = row.integration?.features;
  const spotSwap = features?.includes("Spot Swap") || row.spotSwapCount > 0;
  const orderCount = row.totalOrders - row.spotSwapCount;
  const spotOrders =
    !spotSwap || features?.includes("Advanced orders") || orderCount > 0;
  const entries = products.flatMap((product) => {
    const orderEntry = {
      product,
      source: "orders" as const,
      label: product === PRODUCTS.twap ? "TWAP (old) orders" : "Spot orders",
      last: row.spotSwapCount ? row.lastSpotOrder : row.lastPlaced,
      active: orderCount > 0,
      loading: row.activityIssue === "loading",
      missing:
        !!row.activityIssue ||
        (product === PRODUCTS.spot && historyUnavailable),
    };
    const swapEntry = {
      product,
      source: "swap" as const,
      label: "Spot swap",
      last: row.lastSpotSwap,
      active: row.spotSwapCount > 0,
      loading: orderEntry.loading,
      missing: orderEntry.missing,
    };
    if (product === PRODUCTS.liquidityHub)
      return [
        {
          ...swapEntry,
          label: PRODUCTS.liquidityHub,
          last: row.lastSwap,
          active: !!row.lastSwap || !!row.swapCount,
          loading: row.swapCount === undefined && swapsLoading,
          missing: row.swapCount === undefined,
        },
      ];
    if (product === PRODUCTS.twap) return [orderEntry];
    return [
      ...(spotOrders ? [orderEntry] : []),
      ...(spotSwap ? [swapEntry] : []),
    ];
  });
  const incomplete = entries.some((entry) => entry.missing);
  const loading = entries.some((entry) => entry.loading);
  const activeProducts = new Set(
    entries.filter((entry) => entry.active).map((entry) => entry.product),
  );
  const activeCount = activeProducts.size;
  const unknownCount = entries.some(
    (entry) => entry.missing && !activeProducts.has(entry.product),
  );
  const status =
    row.lastActivity && snapshot - row.lastActivity <= 86_400_000
      ? "Active"
      : loading
        ? "Loading"
        : incomplete || !entries.length || (activeCount && !row.lastActivity)
          ? "Unknown"
          : row.lastActivity
            ? "Quiet"
            : "Inactive";
  return {
    entries,
    totalProducts: products.length,
    status,
    activeCount: unknownCount || !entries.length ? null : activeCount,
  };
}

export function tradingAppNetworks(row: TradingAppRow, hubOnly: boolean) {
  const integration = row.integration;
  if (!integration) return [];
  const groups: { product: string; chains: number[] }[] = [];
  if (!hubOnly) {
    if (integration.products.includes(PRODUCTS.spot)) {
      const observed = row.chains
        .filter((chain) => chain.orders.length)
        .map((chain) => chain.chainId);
      const chains = [
        ...new Set([...integration.spot, ...integration.catalog, ...observed]),
      ].filter((id) => id > 0 && id !== 31337);
      groups.push({ product: PRODUCTS.spot, chains });
    }
    if (integration.products.includes(PRODUCTS.twap))
      groups.push({ product: PRODUCTS.twap, chains: integration.twap });
  }
  if (integration.liquidityHub.length)
    groups.push({
      product: PRODUCTS.liquidityHub,
      chains: integration.liquidityHub,
    });
  return groups;
}

export function tradingAppSwapsHref(
  row: TradingAppRow,
  query: string,
  snapshot: number,
) {
  const params = partnerScopeSearch(row.partnerId, query);
  params.delete("partner_id");
  params.set("product", "liquidityHub");
  params.set("view", "orders");
  params.set("activity_end", String(snapshot));
  return `/partners/${encodeURIComponent(row.partnerId)}?${params}`;
}

/** Row counts must open exactly their cohort, without unrelated hidden facets. */
export function tradingAppOrdersHref(
  row: Pick<TradingAppRow, "partnerId" | "chains" | "chainId">,
  query: string,
  filters: {
    status?: OverviewOrderStatus;
    deadline?: "past";
    errors?: "latest";
    chainId?: number;
  } = {},
): string {
  const chainIds = rowChainIds(row, filters.chainId);
  const search = partnerScopeSearch(row.partnerId, query, chainIds);
  if (filters.status) search.set("order_status", filters.status);
  if (filters.deadline) {
    search.set("order_status", "active");
    search.set("order_deadline", filters.deadline);
  }
  if (filters.errors) {
    search.set("order_status", "active");
    search.set("order_errors", filters.errors);
  }
  return `/orders${search.size ? `?${search}` : ""}`;
}

function rowChainIds(
  row: Pick<TradingAppRow, "partnerId" | "chains" | "chainId">,
  chainIdOverride?: number,
): string[] | undefined {
  const chainId = chainIdOverride ?? row.chainId;
  if (chainId !== undefined) return [String(chainId)];
  return row.partnerId.toLowerCase().startsWith("adapter-")
    ? row.chains.map((chain) => String(chain.chainId))
    : undefined;
}

/**
 * The overview has already assigned each scoped order to one partner/network.
 * Keep that exact cohort, including known apps with no activity; chain.stats
 * and legacy card-local network selections never participate in table totals.
 */
export function buildTradingAppRows(
  partnerCards: readonly PartnerCard[],
  snapshot = Date.now(),
  grouping: TradingAppGrouping = "apps",
  includeInactive = false,
): TradingAppRow[] {
  return partnerCards.flatMap((card) => {
    if (grouping === "apps")
      return [buildTradingAppRow(card, card.chains, snapshot)];
    return card.chains
      .filter((chain) => includeInactive || chain.orders.length > 0)
      .map((chain) => buildTradingAppRow(card, [chain], snapshot, chain));
  });
}

/** The integration directory also includes apps that have no Spot partner card. */
export function buildPartnerActivityRows(
  integrations: ScopedPartnerIntegration[],
  partnerCards: PartnerCard[],
  snapshot: number,
  activity: Record<string, LegacyActivity | "loading" | "unavailable"> = {},
): TradingAppRow[] {
  const byId = new Map(partnerCards.map((card) => [card.partnerId, card]));
  return integrations.map((integration) => {
    const { id, name } = integration;
    const chains = integration.twap.length ? [] : (byId.get(id)?.chains ?? []);
    const card = { partnerId: id, partnerName: name, chains };
    const row = { ...buildTradingAppRow(card, chains, snapshot), integration };
    if (!integration.twap.length) {
      if (
        !integration.spot.length &&
        !integration.catalog.length &&
        !row.totalOrders &&
        integration.reportedProduct !== "spot"
      )
        return { ...row, activityIssue: "unsupported" };
      return row;
    }
    const legacy = activity[id] ?? "unavailable";
    if (typeof legacy === "string") return { ...row, activityIssue: legacy };
    const { totalOrders, totalUsd, pricedOrders, lastPlaced, previousOrders } =
      legacy;
    return {
      ...row,
      legacy,
      totalOrders,
      totalUsd,
      pricedOrders,
      lastPlaced,
      previousOrders,
    };
  });
}

function buildTradingAppRow(
  card: PartnerCard,
  chains: PartnerChainEntry[],
  snapshot: number,
  network?: PartnerChainEntry,
): TradingAppRow {
  const orders = chains.flatMap((chain) => chain.orders);
  const groups = groupOverviewOrders(orders);
  let totalUsd = 0;
  let pricedOrders = 0;
  let lastSpotOrder: number | undefined;
  let lastSpotSwap: number | undefined;
  let spotSwapCount = 0;
  for (const order of orders) {
    totalUsd += getOrderValueUsd(order);
    if (reportedNumber(order.totalUSDAmount) !== undefined) pricedOrders++;
    const placed = placementTime(order);
    if (getSpotOrderCategory(order) === "Swap") {
      spotSwapCount++;
      if (
        placed !== undefined &&
        (lastSpotSwap === undefined || placed > lastSpotSwap)
      )
        lastSpotSwap = placed;
    } else if (
      placed !== undefined &&
      (lastSpotOrder === undefined || placed > lastSpotOrder)
    ) {
      lastSpotOrder = placed;
    }
  }
  const lastPlaced =
    Math.max(lastSpotOrder ?? 0, lastSpotSwap ?? 0) || undefined;
  return {
    rowId: network
      ? `network:${network.chainId}:${card.partnerId}`
      : `app:${card.partnerId}`,
    partnerId: card.partnerId,
    partnerName: card.partnerName,
    chainId: network?.chainId,
    chainName: network?.chainName,
    chains,
    orders,
    groups,
    totalOrders: orders.length,
    totalUsd,
    pricedOrders,
    failedRate: orders.length
      ? groups.failed.length / orders.length
      : undefined,
    activePastDeadline: groups.active.filter((order) => {
      const deadline = deadlineTime(order);
      return (
        deadline !== undefined &&
        Number.isFinite(snapshot) &&
        deadline <= snapshot
      );
    }).length,
    activeLatestErrors: groups.active.filter(hasLastExecutionError).length,
    lastPlaced,
    lastSpotOrder,
    lastSpotSwap,
    spotSwapCount,
  };
}

export const additionalSpotStatuses = (
  Object.keys(OVERVIEW_STATUSES) as OverviewOrderStatus[]
).filter((status) => !["completed", "active", "failed"].includes(status));

export function visibleAdditionalSpotStatuses(rows: TradingAppRow[]) {
  return additionalSpotStatuses.filter((status) =>
    rows.some((row) => (tradingAppOutcome(row, status) ?? 0) > 0),
  );
}

export function tradingAppOutcome(
  row: TradingAppRow,
  status: OverviewOrderStatus,
) {
  if (row.activityIssue) return undefined;
  if (!row.legacy) return row.groups[status].length;
  if (
    status === "active" ||
    status === "completed" ||
    status === "cancelled" ||
    status === "expired"
  )
    return row.legacy.outcomes[status];
  return undefined;
}

function sortValue(
  row: TradingAppRow,
  key: Exclude<
    TradingAppSortKey,
    "partnerName" | "chainName" | "needsAttention"
  >,
): number | undefined {
  if (
    key === "pendingSwaps" ||
    key === "successfulSwaps" ||
    key === "failedSwaps" ||
    key === "lastSwap" ||
    key === "swapCount" ||
    key === "lastActivity"
  )
    return row[key];
  if (row.activityIssue) return undefined;
  if (key === "totalUsd" && row.totalOrders > 0 && row.pricedOrders === 0)
    return undefined;
  if (
    key === "totalOrders" ||
    key === "totalUsd" ||
    key === "failedRate" ||
    key === "lastPlaced" ||
    key === "orderChange"
  )
    return row[key];
  return tradingAppOutcome(row, key);
}

export function withTradingAppComparison(
  rows: TradingAppRow[],
  previousRows: TradingAppRow[] | undefined,
): TradingAppRow[] {
  if (!previousRows) return rows;
  const previous = new Map(
    previousRows.map((row) => [row.rowId, row.totalOrders]),
  );
  return rows.map((row) => {
    if (row.activityIssue) return row;
    const previousOrders = row.legacy
      ? row.legacy.previousOrders
      : (previous.get(row.rowId) ?? 0);
    return {
      ...row,
      previousOrders,
      orderChange: previousOrders
        ? (row.totalOrders - previousOrders) / previousOrders
        : undefined,
    };
  });
}

/** Numeric values sort numerically; no-activity failure rates stay last either way. */
export function sortTradingAppRows(
  rows: readonly TradingAppRow[],
  key: TradingAppSortKey = "needsAttention",
  direction: TradingAppSortDirection = "desc",
): TradingAppRow[] {
  return [...rows].sort((a, b) => {
    const name = a.partnerName.localeCompare(b.partnerName);
    const identity = a.partnerId.localeCompare(b.partnerId);
    const network = (a.chainName ?? "").localeCompare(b.chainName ?? "");
    const rowIdentity = a.rowId.localeCompare(b.rowId);
    const tie = name || identity || network || rowIdentity;
    if (key === "partnerName")
      return (
        (direction === "asc" ? name : -name) ||
        identity ||
        network ||
        rowIdentity
      );
    if (key === "chainName")
      return (direction === "asc" ? network : -network) || tie;
    if (key === "needsAttention") {
      const comparison =
        b.activePastDeadline - a.activePastDeadline ||
        b.activeLatestErrors - a.activeLatestErrors ||
        b.groups.failed.length - a.groups.failed.length ||
        b.totalOrders - a.totalOrders;
      return (direction === "desc" ? comparison : -comparison) || tie;
    }
    const left = sortValue(a, key);
    const right = sortValue(b, key);
    if (left === undefined) return right === undefined ? tie : 1;
    if (right === undefined) return -1;
    return (direction === "asc" ? left - right : right - left) || tie;
  });
}
