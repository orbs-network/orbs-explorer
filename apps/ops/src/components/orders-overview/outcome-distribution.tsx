"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@orbs/ui/controls/button";
import { cn } from "@orbs/domain/utils/utils";
import { formatOrderUsd, formatShare, STATUS_COLORS } from "./overview-display";

const colors = {
  ...STATUS_COLORS,
  successful: "text-success",
  pending: "text-link",
  other: "text-muted-foreground",
};

type OutcomeRow = {
  count: number;
  usd: number;
  priced: number;
  key: keyof typeof colors;
  label: string;
} & (
  | { href: string }
  | { expanded: boolean; toggle: () => void; detail?: ReactNode }
);

export function OutcomeDistribution({
  rows,
  hub = false,
  children,
}: {
  rows: OutcomeRow[];
  hub?: boolean;
  children?: ReactNode;
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <>
      <section
        aria-label={hub ? "Swap outcomes" : "Order outcomes"}
        className="flex flex-wrap gap-px overflow-hidden rounded-xl bg-border/50"
      >
        {rows.map((row) => {
          const link = "href" in row;
          const className = cn(
            "flex min-w-0 flex-1 basis-[45%] flex-col items-stretch justify-start rounded-none bg-card px-3 py-2.5 text-left text-xs tabular-nums sm:basis-[30%]  sm:px-3.5 xl:basis-0",
            row.count > 0 &&
              "hover:bg-control-hover dark:hover:bg-control-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            rows.length === 4 && "sm:basis-[22%]",
            !link && row.expanded && "bg-control-hover",
          );
          const content = (
            <>
              <span className="flex flex-1 items-start justify-between gap-1 font-medium">
                {row.key === "active" ? "Active from this period" : row.label}
                {row.count > 0 &&
                  (!link && row.expanded ? (
                    <ChevronDown
                      className="size-3 shrink-0 self-center text-muted-foreground"
                      aria-hidden
                    />
                  ) : (
                    <ChevronRight
                      className="size-3 shrink-0 self-center text-muted-foreground"
                      aria-hidden
                    />
                  ))}
              </span>
              <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-1">
                <span className={cn("text-xl font-semibold", colors[row.key])}>
                  {row.count.toLocaleString()}
                </span>
                <span className="text-muted-foreground">
                  {formatShare(row.count, total)}
                </span>
              </span>
              <span className="text-muted-foreground">
                {row.count && !row.priced ? "—" : formatOrderUsd(row.usd)}{" "}
                {hub ? "input" : "placed"}
                {row.priced > 0 &&
                  row.priced < row.count &&
                  ` · ${row.priced}/${row.count} priced`}
              </span>
            </>
          );
          return !row.count ? (
            <div key={row.key} className={className}>
              {content}
            </div>
          ) : link ? (
            <Link
              key={row.key}
              prefetch={false}
              className={className}
              href={row.href}
            >
              {content}
            </Link>
          ) : (
            <Button
              key={row.key}
              variant="ghost"
              size="content"
              className={className}
              aria-expanded={row.expanded}
              onClick={row.toggle}
            >
              {content}
            </Button>
          );
        })}
      </section>
      {rows.map(
        (row) =>
          "detail" in row &&
          row.expanded &&
          row.count > 0 && (
            <div key={row.key} className="overflow-hidden rounded-md">
              {row.detail}
            </div>
          ),
      )}
      {children && (
        <div className="overflow-hidden rounded-md bg-card">{children}</div>
      )}
    </>
  );
}
