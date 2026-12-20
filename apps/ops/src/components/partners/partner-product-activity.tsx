"use client";

import { ConfiguredFee } from "@/components/partners/configured-fee";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Panel, TableFrame } from "@/components/operations/primitives";
import { NetworkIcon } from "@orbs/ui/controls/network";
import { partnerSectionHref } from "@/lib/partner-navigation";
import { useOrderScope } from "@/hooks/use-order-scope";
import { PartnerSummary } from "./partner-summary";
import {
  PartnerOverviewSkeleton,
  TableSkeleton,
} from "@/components/loading-skeletons";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { fetchElastic } from "@orbs/domain/api/fetch-elastic";
import { LIQUIDITY_HUB_ELASTIC_SERVER_URL } from "@orbs/domain/consts";
import { getSwaps } from "@orbs/domain/liquidity-hub/elastic-queries/get-swap";
import type { LiquidityHubSwap } from "@orbs/domain/liquidity-hub/types";
import { partnerOverride } from "@orbs/domain/partners";
import { getChainName } from "@orbs/domain/utils/utils";
import { Button } from "@orbs/ui/controls/button";
import {
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@orbs/ui/controls/table";
import { ContinuousTable } from "@/components/operations/continuous-table";
import {
  formatOrderDate,
  formatOrderUsd,
} from "@/components/orders-overview/overview-display";
import { reportedNumber } from "@/lib/order-diagnostics";
import { orderPeriodRange } from "@/lib/order-period";
import type { LegacyActivity } from "@/lib/legacy-twap-activity";

import {
  ProductActivityDetail,
  type ActivityRow,
} from "./product-activity-table";

export function PartnerProductActivity({
  partnerId,
  website,
  product,
  overview,
  detail,
}: {
  detail?: {
    id: string;
    network: string;
    contract?: string;
    timestamp?: number;
  };
  networks?: number[];
  website?: string;
  partnerId: string;
  overview: boolean;
  product: "twap" | "liquidityHub";
}) {
  const search = useSearchParams();
  const scope = useOrderScope();
  const { period, chainIds } = scope;
  const chains = detail ? [detail.network] : chainIds;
  const partner = partnerOverride(partnerId);
  const activityHref = partnerSectionHref(partnerId, search, product);
  const status = search.get("order_status");
  const swapStatus = !detail && !overview ? search.get("swap_status") : null;
  const swapFilters: Record<string, object> = {
    successful: { terms: { "swapStatus.keyword": ["success", "succeeded"] } },
    pending: { term: { "swapStatus.keyword": "during" } },
    failed: { term: { "swapStatus.keyword": "failed" } },
    other: {
      bool: {
        must_not: {
          terms: {
            "swapStatus.keyword": ["success", "succeeded", "during", "failed"],
          },
        },
      },
    },
  };
  const filter =
    swapStatus && Object.hasOwn(swapFilters, swapStatus)
      ? swapFilters[swapStatus]
      : null;
  const [openedAt] = useState(Date.now);
  const requestedEnd = Number(search.get("activity_end"));
  const end =
    Number.isSafeInteger(requestedEnd) &&
    requestedEnd > 0 &&
    requestedEnd <= openedAt
      ? requestedEnd
      : openedAt;
  const legacy = useQuery({
    queryKey: ["legacy-twap", "details", partnerId, period, chains, detail],
    enabled: product === "twap",
    queryFn: async ({ signal }): Promise<LegacyActivity> => {
      const params = new URLSearchParams({
        partner: partnerId,
        period,
        details: "1",
      });
      if (detail) {
        params.set("order_id", detail.id);
        params.set("contract", detail.contract ?? "");
      }
      for (const chain of chains) params.append("chain_id", chain);
      const response = await fetch(`/api/legacy-twap?${params}`, { signal });
      if (!response.ok) throw new Error("TWAP order history unavailable");
      return response.json();
    },
  });
  const swaps = useInfiniteQuery({
    queryKey: [
      "partner-lh-swaps",
      partnerId,
      period,
      chains,
      end,
      detail,
      swapStatus,
    ],
    enabled: product === "liquidityHub",
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const body = getSwaps({
        dex: [partnerId, ...(partner?.identifiers ?? [])],
        chainId: chains,
        sessionId: detail ? [detail.id] : undefined,
        page: pageParam,
        limit: 100,
        startDate:
          detail || period === "all"
            ? undefined
            : end - Number(period) * 86400000,
        endDate: detail ? undefined : end,
      });
      if (filter)
        body.query.bool.filter = [
          ...body.query.bool.filter,
          filter,
        ] as typeof body.query.bool.filter;
      return fetchElastic<LiquidityHubSwap>(
        LIQUIDITY_HUB_ELASTIC_SERVER_URL,
        body,
        signal,
      );
    },
    getNextPageParam: (last, pages) =>
      last.length === 100 ? pages.length : undefined,
  });
  const twap = product === "twap";
  const rows: ActivityRow[] = twap
    ? (legacy.data?.orders ?? [])
        .filter(
          (order) => detail || overview || !status || status === order.status,
        )
        .map((order) => ({
          key: `${order.chainId}:${order.contract}:${order.id}`,
          id: order.id,
          chain: order.chainId,
          status: order.status,
          usd: order.usd,
          time: order.placed,
          order,
          input: order.inputSymbol,
          output: order.outputSymbol,
          inputToken: order.inputToken,
          outputToken: order.outputToken,
          wallet: order.maker,
          tx: order.transactionHash,
        }))
    : (swaps.data?.pages.flat() ?? []).map((swap) => ({
        key: `${swap.chainId}:${swap.sessionId}:${swap.timestamp}`,
        id: swap.txHash || swap.sessionId,
        chain: swap.chainId,
        status: swap.swapStatus,
        usd:
          reportedNumber(swap.amountInUSD) ?? reportedNumber(swap.dollarValue2),
        time: Date.parse(swap.timestamp),
        session: swap.sessionId,
        input: swap.tokenInSymbol,
        output: swap.tokenOutSymbol,
        inputToken: swap.tokenInAddress,
        outputToken: swap.tokenOutAddress,
        wallet: swap.user,
        tx: swap.txHash,
        exchange: swap.exchange,
        gas: reportedNumber(swap.gasUsed),
        block: reportedNumber(swap.blockNumber),
      }));
  const title = twap ? "TWAP orders" : "Liquidity Hub swaps";
  const result = twap ? legacy : swaps;
  const partial = !twap && swaps.hasNextPage;
  const priced = rows.filter((row) => row.usd != null);
  const byNetwork = new Map<number, { count: number; latest: number }>();
  for (const row of rows) {
    const previous = byNetwork.get(row.chain);
    byNetwork.set(row.chain, {
      count: (previous?.count ?? 0) + 1,
      latest: Math.max(previous?.latest ?? 0, row.time),
    });
  }
  const countLabel = twap ? "Orders" : "Swaps";
  const pathname = usePathname();
  function detailHref(row: ActivityRow) {
    const params = new URLSearchParams(search);
    params.set("network", String(row.chain));
    if (row.order) params.set("contract", row.order.contract);
    else params.set("timestamp", String(row.time));
    return `${pathname}/${row.order ? "twap" : "swap"}/${encodeURIComponent(row.order?.id || row.session || row.id)}?${params}`;
  }
  const selected =
    detail &&
    rows.find((row) =>
      row.order
        ? row.order.id === detail.id &&
          row.order.contract.toLowerCase() === detail.contract?.toLowerCase()
        : row.session === detail.id && row.time === detail.timestamp,
    );
  return result.isPending ? (
    overview ? (
      <PartnerOverviewSkeleton />
    ) : (
      <TableSkeleton label={`Loading ${title}`} />
    )
  ) : result.isError && !rows.length ? (
    <div role="alert" className="rounded-xl bg-destructive/10 p-5">
      <h2 className="font-semibold">{title} unavailable</h2>
      <Button
        variant="outline"
        className="mt-3"
        onClick={() => result.refetch()}
      >
        Try again
      </Button>
    </div>
  ) : detail ? (
    selected ? (
      <ProductActivityDetail row={selected} />
    ) : (
      <p role="status" className="rounded-xl bg-card p-6">
        {twap ? "TWAP order" : "Swap"} not found.
      </p>
    )
  ) : overview ? (
    <>
      <PartnerSummary title={title} website={website}>
        <ConfiguredFee
          summary
          partnerId={partnerId}
          chainIds={chains}
          product={product}
        />
        <dl
          className={twap ? "grid grid-cols-2 gap-3" : "grid grid-cols-3 gap-3"}
        >
          <div>
            <dt className="text-xs text-muted-foreground">
              {partial ? "Loaded swaps" : countLabel}
            </dt>
            <dd>
              <Link
                href={activityHref}
                className="inline-flex items-center gap-1 rounded-sm text-xl font-semibold tabular-nums hover:text-link focus-visible:ring-2 focus-visible:ring-ring"
              >
                {rows.length.toLocaleString()}{" "}
                <ChevronRight
                  aria-hidden
                  className="size-3.5 text-muted-foreground"
                />
              </Link>
            </dd>
          </div>
          {!twap && (
            <div>
              <dt className="text-xs text-muted-foreground">
                {partial ? "Loaded swap value" : "Swap value"}
              </dt>
              <dd className="text-xl font-semibold tabular-nums">
                {priced.length || !rows.length
                  ? formatOrderUsd(
                      priced.reduce((sum, row) => sum + (row.usd ?? 0), 0),
                    )
                  : "—"}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted-foreground">
              {partial
                ? "Networks in loaded swaps"
                : twap
                  ? "Networks with orders"
                  : "Networks with swaps"}
            </dt>
            <dd className="text-xl font-semibold tabular-nums">
              {byNetwork.size}
            </dd>
          </div>
        </dl>
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>
            {rows.length
              ? `Last ${twap ? "order" : "swap"} ${formatOrderDate(rows[0].time)}`
              : `No ${countLabel.toLowerCase()} in this scope`}
          </p>
          {!twap && priced.length > 0 && priced.length < rows.length && (
            <p>
              {priced.length} of {rows.length} priced
            </p>
          )}
        </div>
      </PartnerSummary>
      <Panel
        title={`${twap ? "TWAP" : "Liquidity Hub"} networks · ${partial ? "loaded swaps" : countLabel.toLowerCase()} in ${orderPeriodRange(period)}`}
      >
        {byNetwork.size ? (
          <TableFrame label="Partner network activity">
            <TableHeader>
              <TableRow>
                {["Network", countLabel, twap ? "Last order" : "Last swap"].map(
                  (label) => (
                    <TableHead scope="col" key={label}>
                      {label}
                    </TableHead>
                  ),
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...byNetwork]
                .sort((a, b) => b[1].count - a[1].count)
                .map(([chain, activity]) => {
                  const params = new URLSearchParams(
                    activityHref.split("?")[1],
                  );
                  params.set("view", "orders");
                  params.delete("order_status");
                  params.set("chain_id", String(chain));
                  return (
                    <TableRow key={chain}>
                      <TableCell>
                        <span className="inline-flex items-center gap-2">
                          <NetworkIcon chainId={chain} className="size-4" />
                          {getChainName(chain) ?? chain}
                        </span>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        <Link
                          className="rounded text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                          href={`/partners/${encodeURIComponent(partnerId)}?${params}`}
                        >
                          {activity.count.toLocaleString()}
                        </Link>
                      </TableCell>
                      <TableCell>{formatOrderDate(activity.latest)}</TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </TableFrame>
        ) : (
          <p className="text-sm text-muted-foreground">
            No networks with {countLabel.toLowerCase()} in this scope.
          </p>
        )}
      </Panel>
    </>
  ) : (
    <section className="min-w-0 space-y-3 rounded-xl bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          {title}
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {rows.length.toLocaleString()}
            {partial ? "+" : ""}
          </span>
        </h2>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {((twap && status) || (!twap && filter)) && (
            <Link className="text-link hover:underline" href={activityHref}>
              Clear {twap ? status : swapStatus} filter
            </Link>
          )}
        </div>
      </header>
      {!rows.length ? (
        <p>No {title} in this scope.</p>
      ) : (
        <ContinuousTable
          label={title}
          items={rows}
          rowHref={detailHref}
          itemKey={(row) => row.key}
          header={
            <TableRow>
              <TableHead scope="col">{twap ? "Order ID" : "Swap ID"}</TableHead>
              <TableHead scope="col">Network</TableHead>
              <TableHead scope="col">Status</TableHead>
              {!twap && (
                <TableHead scope="col" className="text-right">
                  Value (USD)
                </TableHead>
              )}
              <TableHead scope="col" className="text-right">
                {twap ? "Placed" : "Swap time"}
              </TableHead>
            </TableRow>
          }
          minWidth={twap ? 570 : 680}
          rowContent={(row) => (
            <>
              <TableCell className="font-mono text-xs" title={row.id}>
                <Link
                  prefetch={false}
                  href={detailHref(row)}
                  className="text-link hover:underline"
                >
                  {row.id.length > 20
                    ? row.id.slice(0, 9) + "…" + row.id.slice(-7)
                    : row.id}
                </Link>
              </TableCell>
              <TableCell>
                <span className="flex items-center gap-2">
                  <NetworkIcon chainId={row.chain} className="size-4" />
                  {getChainName(row.chain) ?? row.chain}
                </span>
              </TableCell>
              <TableCell>
                <ActivityStatus status={row.status} />
              </TableCell>
              {!twap && (
                <TableCell className="text-right font-medium tabular-nums">
                  {row.usd == null ? "—" : formatOrderUsd(row.usd)}
                </TableCell>
              )}
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatOrderDate(row.time)}
              </TableCell>
            </>
          )}
        />
      )}
      {!twap && swaps.hasNextPage && (
        <Button
          variant="outline"
          disabled={swaps.isFetchingNextPage}
          onClick={() => swaps.fetchNextPage()}
        >
          {swaps.isFetchNextPageError
            ? "Retry loading more swaps"
            : "Load more swaps"}
        </Button>
      )}
    </section>
  );
}

function ActivityStatus({ status }: { status: string }) {
  const label = status === "during" ? "pending" : status || "unknown";
  const tone = ["completed", "success", "succeeded"].includes(label)
    ? "text-success"
    : label === "failed"
      ? "text-destructive"
      : ["active", "pending"].includes(label)
        ? "text-link"
        : "text-muted-foreground";
  return (
    <span
      className={`inline-flex items-center gap-2 text-xs font-medium capitalize ${tone}`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}
