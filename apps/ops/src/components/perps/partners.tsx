"use client";

import { Fragment, useMemo, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ExternalLink,
  ArrowUp,
  ArrowUpDown,
  RefreshCw,
  ChevronDown,
  SlidersHorizontal,
  Search,
} from "lucide-react";
import { perpsPartnerRows } from "@/lib/perps-partners";
import { NetworkIcon } from "@orbs/ui/controls/network";
import { Badge } from "@orbs/ui/controls/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
} from "@orbs/ui/controls/dropdown-menu";
import { ReportExport } from "@/components/orders-overview/export-comparison";
import { Button } from "@orbs/ui/controls/button";
import { Input } from "@orbs/ui/controls/input";
import { TableCell, TableHead, TableRow } from "@orbs/ui/controls/table";
import { ContinuousTable } from "@/components/operations/continuous-table";
import type { PerpsEntry } from "@/lib/perps-registry";
import { money, reportTime } from "./format";

export function PerpsHeader({ updatedAt }: { updatedAt?: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <header className="flex items-center justify-end">
      <h1 className="sr-only">Partners</h1>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {updatedAt && (
          <span>Last 24 hours · {reportTime.format(updatedAt)} UTC</span>
        )}
        <Button
          variant="outline"
          size="icon"
          className="size-8"
          disabled={pending}
          onClick={() => startTransition(() => router.refresh())}
          aria-label="Refresh Perps partners"
        >
          <RefreshCw
            aria-hidden
            className={
              pending ? "size-3.5 motion-safe:animate-spin" : "size-3.5"
            }
          />
        </Button>
      </div>
    </header>
  );
}

const columns = [
  ["partner", "Partner"],
  ["chain", "Network"],
  ["openPositionCount", "Open positions"],
  ["grossOpenInterestMicros", "Gross open interest"],
  ["totalEquityMicros", "Equity"],
  ["reported", "Reported (UTC)"],
] as const;

export function PerpsPartners({
  snapshots,
  snapshot,
  fees,
}: {
  fees?: Record<string, number | null>;
  snapshot: number;
  snapshots: PerpsEntry[];
}) {
  const params = useSearchParams();
  const search = params.get("app_search") ?? "";
  const sort =
    columns.find(([key]) => key === params.get("app_sort"))?.[0] ??
    "grossOpenInterestMicros";
  const ascending = params.get("app_direction") === "asc";
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    next.delete("table_page_perps_partners");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    window.history.replaceState(
      null,
      "",
      next.size ? "?" + next : window.location.pathname,
    );
  };
  const split = params.get("by_network") !== "0";
  const hideEmpty = params.get("hide_empty") === "1";
  const options = [
    {
      key: "by_network",
      label: "Group networks by partner",
      checked: !split,
    },
    {
      key: "hide_empty",
      label: "Hide rows with no open positions",
      checked: hideEmpty,
    },
  ];
  const enabled = options.filter((option) => option.checked).length;
  const rows = useMemo(() => {
    return perpsPartnerRows(snapshots, search, split, hideEmpty).sort(
      (a, b) => {
        const x = a[sort],
          y = b[sort];
        if (x == null || y == null)
          return Number(x == null) - Number(y == null);
        const diff =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), "en");
        return ascending ? diff : -diff;
      },
    );
  }, [snapshots, search, split, hideEmpty, sort, ascending]);
  return (
    <section
      aria-label="Perps partner comparison"
      className="min-w-0 space-y-3 rounded-xl bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Exposure by partner</h2>
        <div className="relative order-last w-full sm:order-none sm:w-64">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Search partners or networks"
            placeholder="Search apps or networks…"
            className="h-9 pl-9"
            value={search}
            onChange={(e) => update({ app_search: e.target.value })}
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="h-9 gap-2 px-3 text-xs">
              <SlidersHorizontal aria-hidden className="size-4" /> Display
              options
              {enabled > 0 && (
                <span className="rounded bg-link/10 px-1.5 text-xs tabular-nums text-link">
                  {enabled}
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
            {options.map((option) => (
              <DropdownMenuCheckboxItem
                key={option.key}
                checked={option.checked}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={(checked) =>
                  update({
                    [option.key]: checked
                      ? option.key === "by_network"
                        ? "0"
                        : "1"
                      : "",
                  })
                }
                className="min-h-10 cursor-pointer rounded-md text-xs focus:bg-control-hover data-[state=checked]:text-link"
              >
                {option.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <ReportExport
          snapshot={snapshot}
          name="perps-exposure"
          label="Export Perps exposure"
          kind="Comparison"
          disabled={!rows.length || !fees}
          description={
            rows.length +
            " rows · " +
            (split ? "One row per partner and network" : "One row per partner")
          }
          buildReport={(format) => ({
            metadata: {
              snapshot_utc: new Date(snapshot).toISOString(),
              ...(format === "json" && {
                grouping: split ? "partner_network" : "partner",
              }),
            },
            rows: rows.map((row) => ({
              partner_id: row.id,
              partner: row.partner,
              website: row.site?.url ?? null,
              ...(format === "json" && {
                website_status: row.site?.label ?? null,
              }),
              networks: row.chain,
              chain_ids: row.networks.map((n) => n.id).join(", "),
              base_fee_bps: split
                ? (fees?.[row.networks[0].key] ?? null)
                : row.networks
                    .map((n) => n.id + "=" + (fees?.[n.key] ?? "unknown"))
                    .join(", "),
              ...(format === "json" && {
                missing_networks: row.networks
                  .filter((n) => n.missing)
                  .map((n) => n.name)
                  .join(", "),
              }),
              open_positions: row.openPositionCount ?? null,
              gross_open_interest_usd:
                row.grossOpenInterestMicros == null
                  ? null
                  : row.grossOpenInterestMicros / 1e6,
              equity_usd:
                row.totalEquityMicros == null
                  ? null
                  : row.totalEquityMicros / 1e6,
              oldest_report_utc:
                row.reported == null
                  ? null
                  : new Date(row.reported).toISOString(),
            })),
          })}
        />
      </div>
      {rows.length ? (
        <ContinuousTable
          label="Perps partners"
          items={rows}
          itemKey={(row) => row.key}
          defaultPageSize={50}
          minWidth={1210}
          header={
            <TableRow>
              {columns.map(([key, label]) => {
                const active = key === sort;
                const Icon = active
                  ? ascending
                    ? ArrowUp
                    : ArrowDown
                  : ArrowUpDown;
                return (
                  <Fragment key={key}>
                    {key === "chain" && (
                      <TableHead scope="col">Website</TableHead>
                    )}
                    {key === "openPositionCount" && (
                      <TableHead
                        scope="col"
                        title="Configured tier 0 trading fee in basis points"
                      >
                        Base fee
                      </TableHead>
                    )}
                    <TableHead
                      scope="col"
                      className="text-left"
                      aria-sort={
                        active
                          ? ascending
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <Button
                        variant="ghost"
                        size="content"
                        className="inline-flex min-h-9 items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() =>
                          update({
                            app_sort: key,
                            app_direction: (
                              active
                                ? !ascending
                                : key === "partner" || key === "chain"
                            )
                              ? "asc"
                              : "desc",
                          })
                        }
                      >
                        {!split && key === "chain"
                          ? "Networks"
                          : !split && key === "reported"
                            ? "Oldest report (UTC)"
                            : label}
                        <Icon
                          aria-hidden
                          className={active ? "size-3 text-primary" : "size-3"}
                        />
                      </Button>
                    </TableHead>
                  </Fragment>
                );
              })}
            </TableRow>
          }
          rowContent={(row) => (
            <>
              <TableCell title={row.id}>
                <span className="inline-flex min-h-8 items-center text-sm font-medium">
                  {row.partner}
                </span>
              </TableCell>
              <TableCell>
                {row.site ? (
                  <div className="flex flex-col items-start text-xs">
                    <a
                      href={row.site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-sm text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {new URL(row.site.url).host}
                      <ExternalLink aria-hidden className="size-3" />
                    </a>
                    {row.site.label && (
                      <span className="text-muted-foreground">
                        {row.site.label}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <div className="flex max-w-80 flex-wrap gap-1.5">
                  {row.networks.map((network) => (
                    <Badge
                      key={network.key}
                      variant="secondary"
                      title={network.key}
                      className="gap-1.5 px-2 py-1 text-xs font-normal"
                    >
                      <NetworkIcon
                        chainId={Number(network.id)}
                        name={network.name}
                        className="size-3.5"
                      />
                      {network.name}
                      {split && network.id && network.id !== network.name && (
                        <span className="text-muted-foreground">
                          {network.id}
                        </span>
                      )}
                      {network.missing && (
                        <span className="text-warning">No report</span>
                      )}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-xs tabular-nums">
                {fees ? (
                  <BaseFees networks={row.networks} fees={fees} />
                ) : (
                  <span className="text-muted-foreground">Loading…</span>
                )}
              </TableCell>
              <TableCell className="tabular-nums">
                {row.openPositionCount?.toLocaleString("en-US") ?? "—"}
              </TableCell>
              <TableCell className="font-medium tabular-nums">
                {money(row.grossOpenInterestMicros)}
              </TableCell>
              <TableCell className="tabular-nums">
                {money(row.totalEquityMicros)}
              </TableCell>
              <TableCell className="text-xs tabular-nums text-muted-foreground">
                {row.reported == null ? (
                  "—"
                ) : (
                  <time dateTime={new Date(row.reported).toISOString()}>
                    {reportTime.format(row.reported)}
                  </time>
                )}
              </TableCell>
            </>
          )}
        />
      ) : (
        <p
          role="status"
          className="py-8 text-center text-sm text-muted-foreground"
        >
          No rows match your search and display options.
        </p>
      )}
    </section>
  );
}

function BaseFees({
  networks,
  fees,
}: {
  networks: { key: string; name: string }[];
  fees: Record<string, number | null>;
}) {
  const shared = networks.every((n) => fees[n.key] === fees[networks[0].key]);
  return (
    <div className="space-y-1">
      {(shared ? networks.slice(0, 1) : networks).map((network) => {
        const rate = fees[network.key];
        return (
          <div key={network.key}>
            {!shared && (
              <span className="mr-1.5 text-muted-foreground">
                {network.name}
              </span>
            )}
            {rate == null ? (
              <span className="text-muted-foreground">Unknown</span>
            ) : (
              <span className="inline-block whitespace-nowrap rounded-md bg-primary/10 px-1.5 font-medium leading-4 text-link">
                {rate} bps
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
