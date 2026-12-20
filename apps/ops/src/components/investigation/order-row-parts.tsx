"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Copy as CopyIcon } from "lucide-react";
import type { ListOrder } from "@orbs/domain/twap/types";
import type { Token } from "@orbs/domain/types";
import { useToken } from "@orbs/domain/hooks/use-token";
import { useCopy } from "@orbs/domain/hooks/use-copy";
import { hasTokenSymbol } from "@orbs/domain/token-metadata";
import { getTwapOrderChainId } from "@orbs/domain/twap/utils";
import { getOverviewOrderStatus } from "@orbs/domain/twap/utils/orders-overview";
import {
  orderDetailHref,
  type OrderNavigationScope,
} from "../../lib/order-investigation";
import { shortenAddress } from "@orbs/domain/utils/utils";
import { NetworkIcon } from "@orbs/ui/controls/network";
import { Button } from "@orbs/ui/controls/button";
import { InlineSkeleton } from "../loading-skeletons";
import {
  executionErrorCount,
  hasLastExecutionError,
  reportedNumber,
} from "../../lib/order-diagnostics";
import { deadlineTime } from "../../lib/execution-analytics";
import {
  formatOrderDate,
  STATUS_COLORS,
} from "../orders-overview/overview-display";
import {
  orderReasonSummary,
  compactOrderNetwork,
  orderListMessage,
  orderRowStatus,
  relativeOrderTime,
} from "./order-presentation";

export const ORDER_ERROR_CLASS = "text-destructive";

function RowToken({
  address,
  chainId,
  token,
  label,
  resolveMetadata,
  copyable,
}: {
  address: string;
  chainId?: number;
  token?: Token;
  label: "input" | "output";
  resolveMetadata: boolean;
  copyable: boolean;
}) {
  const embedded =
    token?.address?.toLowerCase() === address?.toLowerCase() &&
    hasTokenSymbol(token)
      ? token
      : undefined;
  const { data, isLoading } = useToken(
    address,
    chainId,
    !!embedded || !resolveMetadata,
  );
  const copy = useCopy();
  const symbol =
    embedded?.symbol || (hasTokenSymbol(data) ? data?.symbol : undefined);
  if (symbol)
    return (
      <span className="max-w-20 truncate" title={`${symbol} · ${address}`}>
        {symbol}
      </span>
    );
  if (isLoading)
    return <InlineSkeleton label={`Loading ${label} token`} className="w-12" />;
  return (
    <span className="inline-flex min-w-0 items-center gap-0.5">
      <span
        className="max-w-24 truncate font-mono text-[11px]"
        aria-label={`${label} token ${address || "unreported"}; metadata unavailable`}
      >
        {address ? shortenAddress(address) : "Unreported"}
      </span>
      {address && copyable && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative z-20 size-6 shrink-0 text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-hover/row:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100"
          title={`Copy ${label} token address: ${address}`}
          aria-label={`Copy ${label} token address`}
          onClick={() => copy(address)}
        >
          <CopyIcon aria-hidden className="size-3" />
        </Button>
      )}
    </span>
  );
}

export function OrderRowPair({
  order,
  resolveMetadata = true,
  allowCopy = true,
}: {
  order: ListOrder;
  resolveMetadata?: boolean;
  allowCopy?: boolean;
}) {
  const chainId = getTwapOrderChainId(order);
  return (
    <span className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap font-medium">
      <RowToken
        address={order.inputToken}
        chainId={chainId}
        token={order.metadata.srcToken}
        label="input"
        resolveMetadata={resolveMetadata}
        copyable={allowCopy}
      />
      <ArrowRight
        aria-hidden
        className="size-3 shrink-0 text-muted-foreground"
      />
      <RowToken
        address={order.outputToken}
        chainId={chainId}
        token={order.metadata.dstToken}
        label="output"
        resolveMetadata={resolveMetadata}
        copyable={allowCopy}
      />
    </span>
  );
}

export function OrderIdentityCell({
  order,
  partner,
  scope,
  actions,
}: {
  order: ListOrder;
  partner?: string;
  scope: OrderNavigationScope;
  actions?: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-0.5">
      <div className="flex items-center justify-between gap-1">
        <Link
          href={orderDetailHref(order.hash, order.source, scope)}
          aria-label={`Open order ${order.hash}`}
          title={`Order ${order.hash}`}
          className="inline-flex min-h-6 min-w-0 items-center rounded-sm text-sm text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <OrderRowPair order={order} allowCopy={false} />
        </Link>
        {actions}
      </div>
      {partner && (
        <p
          className="whitespace-normal break-words text-xs leading-snug text-muted-foreground"
          title={partner}
        >
          {partner}
        </p>
      )}
      <p
        className="font-mono text-[11px] text-muted-foreground"
        title={order.hash}
      >
        {shortenAddress(order.hash)}
      </p>
    </div>
  );
}

export function OrderRowNetwork({ order }: { order: ListOrder }) {
  const chainId = getTwapOrderChainId(order);
  const network = compactOrderNetwork(chainId);
  return (
    <span
      className="inline-flex max-w-full items-center gap-1.5 whitespace-normal text-xs leading-snug"
      title={network.title}
    >
      <NetworkIcon chainId={chainId} name={network.label} />
      <span className="min-w-0 break-words">{network.label}</span>
    </span>
  );
}

export function OrderRowStatus({
  order,
  href: _href,
  compact = false,
  reasonDisplay = "truncate",
}: {
  order: ListOrder;
  href: string;
  compact?: boolean;
  reasonDisplay?: "truncate" | "full";
}) {
  const status = getOverviewOrderStatus(order);
  const message = orderListMessage(order);
  const executionError =
    status === "failed" ||
    (status === "active" && hasLastExecutionError(order));
  return (
    <div
      className={
        compact
          ? "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
          : "flex min-w-0 max-w-[29rem] items-center gap-2"
      }
    >
      <span
        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium ${status === "failed" ? ORDER_ERROR_CLASS : STATUS_COLORS[status]}`}
        title={
          `Service status: ${order.metadata.status || "Not provided"}` +
          (compact && message.text
            ? `\n${orderReasonSummary(message.text)}`
            : "")
        }
      >
        {compact && status !== "failed" && (
          <span
            aria-hidden
            className="size-1.5 shrink-0 rounded-full bg-current"
          />
        )}
        {status === "failed" && (
          <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
        )}
        {orderRowStatus(order)}
      </span>
      {!compact && message.text && (
        <p
          className={`min-w-0 text-xs leading-relaxed ${compact ? "basis-full" : ""} ${executionError ? ORDER_ERROR_CLASS : "text-muted-foreground"}`}
          title="Open order details for the full reported reason"
        >
          {reasonDisplay === "full"
            ? message.text
            : orderReasonSummary(message.text)}
        </p>
      )}
    </div>
  );
}

export function OrderRowProgress({ order }: { order: ListOrder }) {
  const success = reportedNumber(order.metadata.chunkSummary?.success),
    planned = reportedNumber(order.metadata.expectedChunks);
  return (
    <span
      className="inline-flex max-w-full flex-col gap-1.5 whitespace-normal text-xs leading-snug tabular-nums text-muted-foreground"
      title="Successful executions out of planned trades; this count does not measure value filled."
    >
      {success === undefined && planned === undefined
        ? "Not reported"
        : success === undefined
          ? `Completed count unavailable · ${planned} planned`
          : planned === undefined
            ? `${success} completed · plan unreported`
            : `${success} of ${planned} trades`}
      {success !== undefined && planned !== undefined && planned > 0 && (
        <span
          aria-hidden
          className="h-1 w-16 max-w-full overflow-hidden rounded-full bg-muted-foreground/25"
        >
          <span
            className="block h-full rounded-full bg-current"
            style={{
              width: `${Math.max(0, Math.min(100, (success / planned) * 100))}%`,
            }}
          />
        </span>
      )}
    </span>
  );
}

export function OrderRowDeadline({
  order,
  now,
}: {
  order: ListOrder;
  now: number;
}) {
  const deadline = deadlineTime(order);
  const active = getOverviewOrderStatus(order) === "active";
  return (
    <span
      className={`whitespace-nowrap text-xs ${active && deadline !== undefined && deadline <= now ? "text-warning" : "text-muted-foreground"}`}
    >
      {deadline === undefined ? (
        "Not reported"
      ) : (
        <>
          <time
            dateTime={new Date(deadline).toISOString()}
            title={formatOrderDate(deadline)}
          >
            <span className="block">
              {new Intl.DateTimeFormat(undefined, {
                dateStyle: "medium",
              }).format(deadline)}
            </span>
            <span className="block text-[11px]">
              {new Intl.DateTimeFormat(undefined, {
                hour: "numeric",
                minute: "2-digit",
                timeZoneName: "short",
              }).format(deadline)}
            </span>
          </time>
          {active && deadline <= now && (
            <span className="block text-[10px]">
              Past deadline · still active
            </span>
          )}
        </>
      )}
    </span>
  );
}

export function OrderRowErrors({ order }: { order: ListOrder }) {
  const errors = executionErrorCount(order);
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap text-xs tabular-nums ${errors && errors > 0 ? ORDER_ERROR_CLASS : "text-muted-foreground"}`}
    >
      {errors !== undefined && errors > 0 && (
        <AlertTriangle aria-hidden className="size-3" />
      )}
      {errors === undefined
        ? "—"
        : errors > 0
          ? `${errors} ${errors === 1 ? "error" : "errors"}`
          : "0"}
    </span>
  );
}

export function OrderRowTime({
  order,
  now,
}: {
  order: ListOrder;
  now: number;
}) {
  return (
    <time
      dateTime={order.timestamp}
      className="whitespace-nowrap text-xs text-muted-foreground"
      title={`Placed ${formatOrderDate(order.timestamp)} · Deadline ${formatOrderDate(deadlineTime(order))}`}
    >
      {relativeOrderTime(order.timestamp, now)}
    </time>
  );
}

function RawValue({ value, label }: { value: unknown; label: string }) {
  const copy = useCopy();
  const text =
    typeof value === "string" || typeof value === "number"
      ? String(value).trim()
      : "";
  return text ? (
    <span className="relative z-20 inline-flex min-w-0 max-w-full items-start gap-1 font-mono text-[11px]">
      <span className="min-w-0 select-text break-all" title={text}>
        {text}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-6 shrink-0 text-muted-foreground"
        onClick={() => copy(text)}
        aria-label={`Copy ${label}`}
        title={`Copy ${label}`}
      >
        <CopyIcon aria-hidden className="size-3" />
      </Button>
    </span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

export function OrderRawDetails({ order }: { order: ListOrder }) {
  const summary = order.metadata.chunkSummary;
  const parsedChainId = getTwapOrderChainId(order);
  const reportedChainId =
    order.order.witness.chainId ?? order.order.witness.chainid;
  const chainId =
    parsedChainId ??
    (reportedChainId == null ? "Unreported" : `${reportedChainId} (invalid)`);
  const fields: [string, string | number | undefined][] = [
    ["Order hash", order.hash],
    ["Chain ID", chainId],
    [
      "Raw status / display",
      `${order.metadata.status || "Unreported"} / ${order.metadata.displayOnlyStatus || "Unreported"}`,
    ],
    ["Raw type", order.metadata.orderType],
    ["Adapter address", order.exchangeAdapter],
    ["Input token address", order.inputToken],
    ["Output token address", order.outputToken],
    ["Latest chunk", summary?.lastChunkStatus],
    ["Returned chunks", reportedNumber(summary?.total)],
  ];
  return (
    <dl
      aria-label="Raw order fields"
      className="grid min-w-0 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3"
    >
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[11px] text-muted-foreground">{label}</dt>
          <dd className="mt-1 min-w-0">
            <RawValue value={value} label={label.toLowerCase()} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
