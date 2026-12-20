"use client";

import { getSpotOrderCategory } from "@orbs/domain/twap/order-category";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import type { Token } from "@orbs/domain/types";
import type { ListOrder, Order } from "@orbs/domain/twap/types";
import { useToken } from "@orbs/domain/hooks/use-token";
import { useSpotPartner } from "@orbs/domain/twap/hooks/use-spot-partner";
import {
  getSpotOrderLimitPrice,
  getTwapOrderChainId,
} from "@orbs/domain/twap/utils";
import {
  getOverviewOrderStatus,
  OVERVIEW_STATUSES,
} from "@orbs/domain/twap/utils/orders-overview";
import { previewFilledAmount } from "@orbs/domain/twap/order-preview";
import { shortenAddress } from "@orbs/domain/utils/utils";
import {
  compactTokenAmount,
  tokenUnits,
} from "@orbs/domain/utils/token-amount";
import { Avatar, AvatarFallback, AvatarImage } from "@orbs/ui/controls/avatar";
import { Badge } from "@orbs/ui/controls/badge";
import { Copy } from "@orbs/ui/controls/copy";
import { Network } from "@orbs/ui/controls/network";
import { OrderPreviewDialog } from "@orbs/ui/spot/order-preview";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@orbs/ui/controls/tooltip";
import { reportedTime } from "./order-presentation";
import {
  formatOrderDate,
  STATUS_COLORS,
} from "../orders-overview/overview-display";

function Quantity({ raw, token }: { raw?: string; token?: Token }) {
  const value = tokenUnits(raw, token?.decimals);
  if (value === undefined)
    return (
      <span className="text-sm font-normal text-muted-foreground">
        Not reported
      </span>
    );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="inline rounded leading-snug tabular-nums [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {compactTokenAmount(value)}
          <span className="ml-1.5 text-xs font-normal text-muted-foreground">
            {token?.symbol || "tokens"}
          </span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-80 break-all font-mono tabular-nums">
        {value} {token?.symbol || "tokens"}
      </TooltipContent>
    </Tooltip>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1.5 break-words text-sm font-medium tabular-nums">
        {children}
      </dd>
    </div>
  );
}

function Wallet({ value }: { value?: string }) {
  return value ? (
    <Copy text={shortenAddress(value)} value={value} tooltip={value} />
  ) : (
    <span className="font-normal text-muted-foreground">Not reported</span>
  );
}

function OperationsPreviewDetails({
  full,
  summary,
}: {
  full: Order;
  summary: ListOrder;
}) {
  const witness = full.order.witness;
  const chainId = getTwapOrderChainId(full);
  const input = useToken(witness.input.token, chainId).data;
  const output = useToken(witness.output.token, chainId).data;
  const app = useSpotPartner(witness.exchange.adapter, chainId);
  const status = getOverviewOrderStatus({
    ...summary,
    metadata: { ...summary.metadata, ...full.metadata },
  });
  const completed = (full.metadata.chunks ?? []).filter((chunk) =>
    /^success$/i.test(chunk.status),
  ).length;
  const planned = full.metadata.expectedChunks;
  const plannedKnown = Number.isSafeInteger(planned) && planned > 0;
  const minimum = getSpotOrderLimitPrice(full);
  const received = previewFilledAmount(full, "output");
  const spent = previewFilledAmount(full, "input");
  const sameRecipient = Boolean(
    witness.swapper &&
    witness.output.recipient &&
    witness.swapper.toLowerCase() === witness.output.recipient.toLowerCase(),
  );
  const fillClass =
    status === "completed"
      ? "bg-success"
      : status === "failed"
        ? "bg-destructive"
        : status === "cancelled" || status === "expired"
          ? "bg-muted-foreground/50"
          : "bg-primary";
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 break-words text-base font-semibold">
            <span>{input?.symbol || shortenAddress(witness.input.token)}</span>
            <ArrowRight
              aria-hidden
              className="size-3.5 text-muted-foreground"
            />
            <span>
              {output?.symbol || shortenAddress(witness.output.token)}
            </span>
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <Network chainId={chainId} variant="inline" />
            <span className="break-words">{app.partnerName}</span>
            <span aria-hidden className="text-muted-foreground/50">
              ·
            </span>
            <span>{getSpotOrderCategory(full) || "—"}</span>
          </div>
        </div>
        <Badge
          variant="outline"
          className={`mt-0.5 shrink-0 gap-1.5 border-0 bg-muted/50 px-2 py-1 text-xs ${STATUS_COLORS[status]}`}
        >
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {OVERVIEW_STATUSES[status].label}
        </Badge>
      </div>

      <section
        aria-label="Trade amounts"
        className="grid min-w-0 gap-3 rounded-xl bg-muted/30 p-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-5"
      >
        <dl className="min-w-0">
          <dt className="text-xs text-muted-foreground">Spend per trade</dt>
          <dd className="mt-2 flex min-w-0 items-center gap-2 text-[23px] font-semibold tracking-tight">
            <Avatar aria-hidden className="size-6 shrink-0">
              <AvatarImage src={input?.logoUrl} alt="" />
              <AvatarFallback className="text-[9px] font-medium tracking-normal">
                {input?.symbol?.slice(0, 2) || "?"}
              </AvatarFallback>
            </Avatar>
            <Quantity raw={witness.input.amount} token={input} />
          </dd>
        </dl>
        <span
          aria-hidden
          className="hidden size-7 place-items-center rounded-full bg-background/70 text-muted-foreground sm:grid"
        >
          <ArrowRight className="size-4" />
        </span>
        <dl className="min-w-0 border-t border-border/40 pt-3 sm:border-0 sm:pt-0">
          <dt className="text-xs text-muted-foreground">
            Minimum receive per trade
          </dt>
          <dd className="mt-2 flex min-w-0 items-center gap-2 text-[23px] font-semibold tracking-tight">
            <Avatar aria-hidden className="size-6 shrink-0">
              <AvatarImage src={output?.logoUrl} alt="" />
              <AvatarFallback className="text-[9px] font-medium tracking-normal">
                {output?.symbol?.slice(0, 2) || "?"}
              </AvatarFallback>
            </Avatar>
            {/^0+$/.test(minimum) ? (
              <span className="text-sm font-normal tracking-normal text-muted-foreground">
                No fixed minimum set
              </span>
            ) : (
              <Quantity raw={minimum} token={output} />
            )}
          </dd>
        </dl>
      </section>

      <section aria-label="Execution" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="text-sm font-semibold">Execution</h4>
          <p className="text-xs tabular-nums text-muted-foreground">
            <span className="font-semibold text-foreground">{completed}</span>{" "}
            of {plannedKnown ? planned : "unknown"} trades completed
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Completed trades"
          aria-valuemin={0}
          aria-valuemax={plannedKnown ? planned : undefined}
          aria-valuenow={
            plannedKnown ? Math.min(completed, planned) : undefined
          }
          className="h-1 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={`h-full rounded-full ${fillClass}`}
            style={{
              width: `${plannedKnown ? Math.min(100, (completed / planned) * 100) : 0}%`,
            }}
          />
        </div>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
          <Detail label="Spent so far">
            {completed === 0 ? (
              <span className="font-normal text-muted-foreground">
                No fills reported
              </span>
            ) : (
              <Quantity raw={spent} token={input} />
            )}
          </Detail>
          <Detail label="Received so far">
            {completed === 0 ? (
              <span className="font-normal text-muted-foreground">
                No fills reported
              </span>
            ) : (
              <Quantity raw={received} token={output} />
            )}
          </Detail>
        </dl>
      </section>

      <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-t border-border/60 pt-4">
        <Detail label="Maximum total spend">
          <Quantity raw={witness.input.maxAmount} token={input} />
        </Detail>
        <Detail label="Slippage tolerance">
          {Number.isFinite(witness.slippage)
            ? `${witness.slippage / 100}%`
            : "Not reported"}
        </Detail>
        <Detail label="Placed">
          {formatOrderDate(reportedTime(full.timestamp))}
        </Detail>
        <Detail label="Deadline">
          {formatOrderDate(reportedTime(witness.deadline))}
        </Detail>
      </dl>

      <dl
        className={`grid gap-x-5 gap-y-3 border-t border-border/60 pt-3 ${sameRecipient ? "" : "sm:grid-cols-2"}`}
      >
        <Detail
          label={sameRecipient ? "Swapper & output recipient" : "Swapper"}
        >
          <Wallet value={witness.swapper} />
        </Detail>
        {!sameRecipient && (
          <Detail label="Output recipient">
            <Wallet value={witness.output.recipient} />
          </Detail>
        )}
      </dl>
    </div>
  );
}

function renderOperationsDetails(full: Order, summary: ListOrder) {
  return <OperationsPreviewDetails full={full} summary={summary} />;
}

export function OperationsOrderPreview(props: {
  order: ListOrder | null;
  detailsHref: string;
  onClose: () => void;
}) {
  return (
    <OrderPreviewDialog
      {...props}
      className="rounded-2xl bg-card sm:max-w-[44rem] [&_[data-slot=dialog-header]]:gap-1 [&_[data-slot=dialog-title]]:text-base"
    >
      {renderOperationsDetails}
    </OrderPreviewDialog>
  );
}
