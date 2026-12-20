"use client";

import { getSpotOrderCategory } from "@orbs/domain/twap/order-category";
import { useRef, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Eye } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ListOrder, Order } from "@orbs/domain/twap/types";
import { spotOrderQueryOptions } from "@orbs/domain/twap/order-query";
import { previewFilledAmount } from "@orbs/domain/twap/order-preview";
import {
  getSpotOrderLimitPrice,
  getTwapOrderChainId,
} from "@orbs/domain/twap/utils";
import {
  getOverviewOrderStatus,
  OVERVIEW_STATUSES,
} from "@orbs/domain/twap/utils/orders-overview";
import { useSpotPartner } from "@orbs/domain/twap/hooks/use-spot-partner";
import { useToken } from "@orbs/domain/hooks/use-token";
import { cn, shortenAddress } from "@orbs/domain/utils/utils";
import {
  tokenUnits,
  compactTokenAmount,
} from "@orbs/domain/utils/token-amount";
import { Button } from "../controls/button";
import { Badge } from "../controls/badge";
import { Copy } from "../controls/copy";
import { Network } from "../controls/network";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../controls/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "../controls/tooltip";
import { Skeleton } from "../skeleton";

export function OrderPreviewButton({
  order,
  onPreview,
  className,
}: {
  order: ListOrder;
  onPreview: (order: ListOrder) => void;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn(
            "size-8 shrink-0 text-muted-foreground hover:text-foreground [@media(pointer:coarse)]:size-11",
            className,
          )}
          aria-label={`Preview order ${order.hash}`}
          onClick={() => onPreview(order)}
        >
          <Eye aria-hidden className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Preview order</TooltipContent>
    </Tooltip>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1.5 break-words text-sm font-medium tabular-nums">
        {children}
      </dd>
    </div>
  );
}

function PreviewAmount({
  raw,
  address,
  chainId,
}: {
  raw?: string;
  address: string;
  chainId?: number;
}) {
  const { data, isLoading } = useToken(address, chainId);
  if (isLoading) return <Skeleton className="h-5 w-28" />;
  const value = tokenUnits(raw, data?.decimals);
  if (value === undefined)
    return (
      <span className="font-normal text-muted-foreground">Not available</span>
    );
  const compact = compactTokenAmount(value);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {compact} {data?.symbol || "tokens"}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-80 break-all font-mono">
        {value} {data?.symbol || "tokens"}
      </TooltipContent>
    </Tooltip>
  );
}

function dateLabel(value: string | number | undefined): string {
  if (!value) return "Not reported";
  const numeric = Number(value);
  const time = Number.isFinite(numeric)
    ? numeric * (numeric < 1e12 ? 1000 : 1)
    : Date.parse(String(value));
  return Number.isFinite(time) && time > 0
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(time)
    : "Not reported";
}

function PreviewDetails({
  full,
  summary,
}: {
  full: Order;
  summary: ListOrder;
}) {
  const witness = full.order.witness;
  const chainId = getTwapOrderChainId(full);
  const input = useToken(witness.input.token, chainId);
  const output = useToken(witness.output.token, chainId);
  const app = useSpotPartner(witness.exchange.adapter, chainId);
  const status = getOverviewOrderStatus({
    ...summary,
    metadata: { ...summary.metadata, ...full.metadata },
  });
  const completed = (full.metadata.chunks ?? []).filter((chunk) =>
    /^success$/i.test(chunk.status),
  ).length;
  const planned = full.metadata.expectedChunks;
  const minimum = getSpotOrderLimitPrice(full);
  const amount = (raw: string | undefined, address: string) => (
    <PreviewAmount raw={raw} address={address} chainId={chainId} />
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
            <span>
              {input.data?.symbol || shortenAddress(witness.input.token)}
            </span>
            <ArrowRight aria-hidden className="size-4 text-muted-foreground" />
            <span>
              {output.data?.symbol || shortenAddress(witness.output.token)}
            </span>
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
            <Network
              chainId={chainId ?? 0}
              showChainId={false}
              variant="compact"
            />
            <span>{app.partnerName}</span>
            <span>{getSpotOrderCategory(full) || "Type not reported"}</span>
          </div>
        </div>
        <Badge
          variant="outline"
          className={
            status === "failed"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : status === "completed"
                ? "border-success/30 bg-success/10 text-success"
                : "border-border bg-muted/40 text-foreground"
          }
        >
          {OVERVIEW_STATUSES[status].label}
        </Badge>
      </div>
      <dl className="grid gap-5 rounded-lg bg-muted/30 p-4 sm:grid-cols-2 [&_dd]:text-base">
        <Fact label="Spend per trade">
          {amount(witness.input.amount, witness.input.token)}
        </Fact>
        <Fact label="Minimum receive per trade">
          {/^0+$/.test(minimum) ? (
            <span className="text-sm font-normal text-muted-foreground">
              No fixed minimum set
            </span>
          ) : (
            amount(minimum, witness.output.token)
          )}
        </Fact>
      </dl>
      <section aria-label="Trade progress" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium">Trades</span>
          <span className="tabular-nums text-muted-foreground">
            {completed} of{" "}
            {Number.isSafeInteger(planned) && planned > 0 ? planned : "unknown"}{" "}
            completed
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Completed trades"
          aria-valuemin={0}
          aria-valuemax={planned > 0 ? planned : undefined}
          aria-valuenow={planned > 0 ? Math.min(completed, planned) : undefined}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary"
            style={{
              width: `${planned > 0 ? Math.min(100, (completed / planned) * 100) : 0}%`,
            }}
          />
        </div>
      </section>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <Fact label="Maximum total spend">
          {amount(witness.input.maxAmount, witness.input.token)}
        </Fact>
        <Fact label="Received so far">
          {amount(previewFilledAmount(full, "output"), witness.output.token)}
        </Fact>
        <Fact label="Placed">{dateLabel(full.timestamp)}</Fact>
        <Fact label="Deadline">{dateLabel(witness.deadline)}</Fact>
      </dl>
      <div className="border-t border-border pt-4">
        <p className="mb-1 text-xs text-muted-foreground">Swapper</p>
        {witness.swapper ? (
          <Copy
            text={shortenAddress(witness.swapper)}
            value={witness.swapper}
            tooltip={witness.swapper}
          />
        ) : (
          <span className="text-sm text-muted-foreground">Not reported</span>
        )}
      </div>
    </div>
  );
}

function PreviewBody({
  summary,
  sinkApiUrl,
  children,
}: {
  summary: ListOrder;
  sinkApiUrl?: string;
  children?: (full: Order, summary: ListOrder) => ReactNode;
}) {
  const queryClient = useQueryClient();
  const query = useQuery(
    spotOrderQueryOptions(
      { hash: summary.hash, source: summary.source, sinkApiUrl },
      queryClient,
    ),
  );
  if (query.isPending)
    return (
      <div
        role="status"
        aria-label="Loading order preview"
        className="space-y-5"
      >
        <span className="sr-only">Loading order preview…</span>
        <Skeleton className="h-10 w-52" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-5 w-full" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      </div>
    );
  if (query.isError)
    return (
      <div role="alert" className="space-y-3 py-6 text-center">
        <p className="font-medium">Couldn’t load this order</p>
        <p className="text-sm text-muted-foreground">
          Try again or open the full order details.
        </p>
        <Button
          variant="outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? "Retrying…" : "Try again"}
        </Button>
      </div>
    );
  if (!query.data)
    return (
      <div role="status" className="space-y-2 py-6 text-center">
        <p className="font-medium">Order not found</p>
        <p className="text-sm text-muted-foreground">
          The selected service did not return this order.
        </p>
      </div>
    );
  return children ? (
    children(query.data, summary)
  ) : (
    <PreviewDetails full={query.data} summary={summary} />
  );
}

export function OrderPreviewDialog({
  order,
  detailsHref,
  onClose,
  sinkApiUrl,
  children,
  className,
}: {
  order: ListOrder | null;
  detailsHref: string;
  onClose: () => void;
  sinkApiUrl?: string;
  children?: (full: Order, summary: ListOrder) => ReactNode;
  className?: string;
}) {
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <Dialog
      open={Boolean(order)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className={cn(
          "flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl sm:p-0 motion-reduce:animate-none [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:right-2 [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:place-items-center",
          className,
        )}
        onOpenAutoFocus={() => {
          returnFocus.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          if (returnFocus.current?.isConnected) {
            event.preventDefault();
            returnFocus.current.focus({ preventScroll: true });
          }
        }}
      >
        <DialogHeader className="shrink-0 border-b border-border p-5 pr-14 text-left">
          <DialogTitle>Order preview</DialogTitle>
          <DialogDescription className="font-mono text-xs">
            {order ? shortenAddress(order.hash, 8) : "Selected order"}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-5">
          {order && (
            <PreviewBody
              key={`${order.hash}:${order.source}:${sinkApiUrl}`}
              summary={order}
              sinkApiUrl={sinkApiUrl}
            >
              {children}
            </PreviewBody>
          )}
        </div>
        <DialogFooter className="shrink-0 border-t border-border p-4">
          <DialogClose asChild>
            <Button variant="outline" className="hidden sm:inline-flex">
              Close
            </Button>
          </DialogClose>
          <Button asChild>
            <Link href={detailsHref} onClick={onClose}>
              Open full order
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
