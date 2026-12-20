"use client";

import { ArrowRight, AlertTriangle } from "lucide-react";
import { getChainName, shortenAddress } from "@orbs/domain/utils/utils";
import { OrderAddress } from "@/components/investigation/order-detail-parts";
import {
  formatOrderDate,
  formatOrderUsd,
} from "@/components/orders-overview/overview-display";
import type { LegacyOrderRow } from "@/lib/legacy-twap-activity";

export type ActivityRow = {
  key: string;
  id: string;
  chain: number;
  status: string;
  usd?: number;
  time: number;
  order?: LegacyOrderRow;
  input?: string;
  output?: string;
  inputToken?: string;
  outputToken?: string;
  wallet?: string;
  tx?: string;
  session?: string;
  exchange?: string;
  gas?: number;
  block?: number;
};

function Outcome({ status }: { status: string }) {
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
      className={`inline-flex items-center gap-1 text-xs font-medium capitalize ${tone}`}
    >
      {label === "failed" ? (
        <AlertTriangle aria-hidden className="size-3.5" />
      ) : (
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
      )}
      {label}
    </span>
  );
}

function ActivityPair({ row }: { row: ActivityRow }) {
  const { order } = row;
  const label = order ? "TWAP order" : "Liquidity Hub swap";
  const input = row.input || (row.inputToken && shortenAddress(row.inputToken));
  const output =
    row.output || (row.outputToken && shortenAddress(row.outputToken));
  return input && output ? (
    <span className="inline-flex items-center gap-1">
      <span className="max-w-24 truncate">{input}</span>
      <ArrowRight aria-hidden className="size-3 text-muted-foreground" />
      <span className="max-w-24 truncate">{output}</span>
    </span>
  ) : (
    label
  );
}

export function ProductActivityDetail({ row }: { row: ActivityRow }) {
  const { order, chain } = row;
  const fields = [
    [order ? "Order ID" : "Session ID", order?.id ?? row.session],
    ["Network", getChainName(chain) ?? chain],
    ["Value (USD)", row.usd == null ? "Not reported" : formatOrderUsd(row.usd)],
    [order ? "Placed" : "Swap time", formatOrderDate(row.time)],
    ["Deadline", order && formatOrderDate(order.deadline)],
    [
      "Order filled",
      order && Number.isFinite(order.progress)
        ? order.progress + "%"
        : undefined,
    ],
    ["Exchange", row.exchange],
    ["Block", row.block?.toLocaleString()],
    ["Gas used", row.gas?.toLocaleString()],
  ] as const;
  const addresses = [
    ["Transaction", row.tx],
    ["Wallet", row.wallet],
    ["Input token", row.inputToken],
    ["Output token", row.outputToken],
    ["TWAP contract", order?.contract],
  ] as const;
  return (
    <section className="rounded-xl bg-card p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          <ActivityPair row={row} />
        </h2>
        <Outcome status={row.status} />
      </div>
      <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-t pt-4 text-sm">
        {fields.map(
          ([name, value]) =>
            value != null &&
            value !== "" && (
              <div className="contents" key={name}>
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className="text-right text-balance tabular-nums [overflow-wrap:anywhere]">
                  {value}
                </dd>
              </div>
            ),
        )}
        {addresses.map(
          ([name, value]) =>
            value && (
              <div className="contents" key={name}>
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className="min-w-0 text-right">
                  <OrderAddress
                    label={name}
                    value={value}
                    chainId={chain}
                    transaction={name === "Transaction"}
                  />
                </dd>
              </div>
            ),
        )}
      </dl>
    </section>
  );
}
