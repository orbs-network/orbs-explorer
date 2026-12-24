import { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { spotSupportedChains } from "../../config/spot-chains";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  Search,
} from "lucide-react";
import { Button } from "@orbs/ui/controls/button";
import { Input } from "@orbs/ui/controls/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orbs/ui/controls/dialog";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@orbs/ui/controls/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orbs/ui/controls/select";
import { useCopy } from "@orbs/domain/hooks/use-copy";
import { cn, shortenAddress } from "@orbs/domain/utils/utils";
import { PaymentLookup } from "../../payment-lookup";
import { ContentSkeleton } from "../../components/ContentSkeleton";
import { QueryRefreshButton } from "../../components/QueryRefreshButton";
import { AdminWorkspaceTotals } from "./AdminWorkspaceTotals";
import { AdminTableCell, AdminTableRow } from "./AdminTable";
import { adminWorkspacePath } from "./admin-workspace";
import { listSetups, WorkspaceError } from "./workspace-request";
import {
  feeLabel,
  products,
  setupColumns,
  setupDirectory,
  statuses,
  type Setup,
  type SortKey,
} from "./setups";

const dates = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const columns = Object.keys(setupColumns) as SortKey[];
const labels = {
  spot: "Spot",
  perps: "Perps",
  approved: "Approved",
  cancelled: "Cancelled",
  pending: "Pending",
};
const tones = {
  pending: "text-warning",
  approved: "text-success",
  cancelled: "text-muted-foreground",
};

function SetupRow({
  row,
  email,
}: {
  email: string;
  row: Setup & { networks: string };
}) {
  const copy = useCopy();
  return (
    <AdminTableRow>
      <AdminTableCell className="col-span-2 whitespace-normal [overflow-wrap:anywhere] lg:min-w-32">
        <Link
          href={adminWorkspacePath(row.id)}
          prefetch={false}
          className="font-semibold after:absolute after:inset-0 after:rounded-md group-hover:text-link hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {row.appName || row.id}
        </Link>
        <span className="ml-2 text-xs uppercase text-muted-foreground">
          {row.type}
        </span>
      </AdminTableCell>
      <AdminTableCell
        label="Dex ID"
        className="whitespace-normal break-all lg:min-w-36"
      >
        {row.dexId}
      </AdminTableCell>
      <AdminTableCell label="Product">{labels[row.product]}</AdminTableCell>
      <AdminTableCell label="Fee wallet">
        <Button
          variant="ghost"
          size="content"
          title={row.feeWallet}
          aria-label={"Copy fee wallet " + row.feeWallet}
          className="relative z-10 font-mono text-link"
          onClick={() => void copy(row.feeWallet)}
        >
          {shortenAddress(row.feeWallet)}
        </Button>
      </AdminTableCell>
      <AdminTableCell label="Fee rate">{feeLabel(row)}</AdminTableCell>
      <AdminTableCell
        label="Networks"
        className="whitespace-normal text-xs leading-5 lg:w-28"
      >
        {row.chainIds.length > 2 ? (
          <Dialog>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="content"
                className="relative z-10 min-h-8 gap-1 text-link hover:text-link hover:underline"
                aria-label={`View ${row.chainIds.length} networks for ${row.appName}`}
              >
                {row.chainIds.length} networks{" "}
                <ChevronRight aria-hidden className="size-3.5" />
              </Button>
            </DialogTrigger>
            <DialogContent className="grid-cols-1 rounded-2xl sm:max-w-xl">
              <DialogHeader className="gap-1 pr-8 text-left">
                <DialogTitle>Networks ({row.chainIds.length})</DialogTitle>
                <DialogDescription className="break-words">
                  {row.appName} · {labels[row.product]}
                </DialogDescription>
              </DialogHeader>
              <ul className="grid max-h-[60dvh] gap-2 overflow-y-auto sm:grid-cols-2">
                {row.chainIds.map((id) => {
                  const chain = spotSupportedChains.find(
                    (item) => item.id === id,
                  );
                  return (
                    <li
                      key={id}
                      className="flex items-center gap-3 rounded-lg bg-card px-3 py-2.5"
                    >
                      {chain && (
                        <Image
                          src={chain.logo}
                          alt=""
                          width={24}
                          height={24}
                          unoptimized
                          className="size-6 shrink-0 rounded-full object-contain"
                        />
                      )}
                      <span className="text-sm font-medium">
                        {chain?.name ?? "Chain " + id}
                      </span>
                      {chain && (
                        <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                          {id}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </DialogContent>
          </Dialog>
        ) : (
          row.networks || "—"
        )}
      </AdminTableCell>
      <AdminTableCell label="Approval">
        <span className={tones[row.status]}>{labels[row.status]}</span>
      </AdminTableCell>
      <AdminTableCell label="Created">
        <time title={row.createdAt} dateTime={row.createdAt}>
          {dates.format(new Date(row.createdAt))}
        </time>
      </AdminTableCell>
      <AdminWorkspaceTotals row={row} email={email} />
      <AdminTableCell className="col-span-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="relative z-10 w-full text-xs"
              aria-label={"Check payments for " + row.appName}
            >
              Check payments
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-y-auto rounded-2xl sm:max-w-[40rem] [&_[data-slot=dialog-close]]:p-1.5 [&_[data-slot=dialog-close]]:rounded-lg [&_[data-slot=dialog-close]]:hover:bg-muted">
            <DialogHeader className="gap-1 pr-9 text-left">
              <DialogTitle className="text-xl">Wallet payments</DialogTitle>
              <DialogDescription className="break-words">
                {row.appName} · {labels[row.product]} fee wallet
              </DialogDescription>
            </DialogHeader>
            <PaymentLookup feeWallet={row.feeWallet} />
          </DialogContent>
        </Dialog>
      </AdminTableCell>
    </AdminTableRow>
  );
}

export function AdminWorkspaces({ email }: { email: string }) {
  const params = useSearchParams();
  const search = params.get("setupSearch") ?? "";
  const product =
    products.find((p) => p === params.get("setupProduct")) ?? "all";
  const status = statuses.find((s) => s === params.get("setupStatus")) ?? "all";
  const [sort, setSort] = useState<SortKey>("createdAt");
  const [descending, setDescending] = useState(true);
  function order(key: SortKey) {
    setDescending(key === sort ? !descending : key === "createdAt");
    setSort(key);
  }
  function filter(changes: Record<string, string>) {
    const next = new URLSearchParams(window.location.search);
    next.delete("setupPage");
    for (const [key, value] of Object.entries(changes)) {
      if (value && (key === "setupSearch" || value !== "all"))
        next.set(key, value);
      else next.delete(key);
    }
    window.history.replaceState(
      null,
      "",
      window.location.pathname +
        (next.size ? "?" + next : "") +
        window.location.hash,
    );
  }
  const queryKey = ["portal-setups", email];
  const query = useQuery({
    queryKey,
    gcTime: 0,
    retry: false,
    queryFn: ({ signal }) => listSetups(signal),
  });
  const error = query.error instanceof WorkspaceError ? query.error : undefined;
  const reference = error?.reference;
  const restricted = error?.status === 401 || error?.status === 403;
  const { counts, rows } = useMemo(
    () =>
      setupDirectory(
        restricted ? [] : (query.data ?? []),
        search,
        product,
        status,
        sort,
        descending,
      ),
    [query.data, restricted, search, product, status, sort, descending],
  );
  const copy = useCopy();
  const Direction = descending ? ArrowDown : ArrowUp;
  if (query.isPending)
    return <ContentSkeleton label="Loading partner setups" />;
  return (
    <section
      aria-label="Setup directory"
      className="overflow-hidden rounded-xl bg-card"
    >
      {query.isError && (
        <div role="alert" className="space-y-2 p-4 text-sm">
          <p>{query.error.message}</p>
          {query.data && !restricted && (
            <p>
              Showing setups from{" "}
              {new Date(query.dataUpdatedAt).toLocaleString()}.
            </p>
          )}
          {reference && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void copy(reference)}
            >
              Copy support reference
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              error?.status === 401
                ? window.location.reload()
                : void query.refetch()
            }
          >
            {error?.status === 401 ? "Reload to sign in" : "Try again"}
          </Button>
        </div>
      )}
      {query.data && !restricted && (
        <>
          <div className="flex flex-wrap items-center gap-3 p-4">
            {(
              [
                ["setupProduct", product, products, "All products"],
                ["setupStatus", status, statuses, "All statuses"],
              ] as const
            ).map(([param, selected, values, all]) => (
              <div
                key={param}
                role="group"
                aria-label={
                  param === "setupProduct" ? "Product" : "Approval status"
                }
                className={cn(
                  "grid w-full gap-1 rounded-lg bg-background p-1 sm:flex sm:w-auto sm:flex-wrap",
                  param === "setupProduct"
                    ? "grid-cols-[auto_1fr_1fr]"
                    : "grid-cols-2",
                )}
              >
                {(["all", ...values] as const).map((value) => (
                  <Button
                    key={value}
                    variant="ghost"
                    size="sm"
                    aria-pressed={selected === value}
                    className="gap-1.5 px-1 sm:px-2 text-xs text-muted-foreground aria-pressed:bg-control-hover aria-pressed:text-foreground"
                    onClick={() => filter({ [param]: value })}
                  >
                    {value === "all" ? all : labels[value]}{" "}
                    <span className="tabular-nums text-muted-foreground">
                      {value === "all"
                        ? values.reduce((n, v) => n + counts[v], 0)
                        : counts[value]}
                    </span>
                  </Button>
                ))}
              </div>
            ))}
            <div className="relative ml-auto min-w-0 flex-1 basis-48 sm:max-w-xs">
              <Search
                aria-hidden
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label="Search setups"
                className="pl-9"
                placeholder="Search setups"
                value={search}
                onChange={(event) =>
                  filter({ setupSearch: event.target.value })
                }
              />
            </div>
            <QueryRefreshButton scope={queryKey} label="Refresh setups" />
            <div className="flex w-full gap-2 lg:hidden">
              <Select
                value={sort}
                onValueChange={(key) => order(key as SortKey)}
              >
                <SelectTrigger aria-label="Sort setups by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {columns.map((key) => (
                    <SelectItem value={key} key={key}>
                      {setupColumns[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon"
                aria-label={descending ? "Sort ascending" : "Sort descending"}
                onClick={() => order(sort)}
              >
                <Direction />
              </Button>
            </div>
          </div>
          {rows.length ? (
            <Table
              aria-label="Partner setups"
              className="block lg:table [&_td]:text-xs [&_td_button]:text-xs max-lg:[&_td]:!py-0 max-lg:[&_tr]:gap-y-4 [&_td]:lg:px-2 [&_td]:lg:py-3 [&_td]:xl:px-3"
            >
              <TableHeader className="hidden lg:table-header-group">
                <TableRow>
                  {columns.map((key) => {
                    const Icon = sort === key ? Direction : ArrowUpDown;
                    return (
                      <TableHead
                        key={key}
                        scope="col"
                        className="px-2 xl:px-3"
                        aria-sort={
                          sort !== key
                            ? undefined
                            : descending
                              ? "descending"
                              : "ascending"
                        }
                      >
                        <Button
                          variant="ghost"
                          size="content"
                          className="min-h-10 gap-1 font-medium"
                          onClick={() => order(key)}
                        >
                          {setupColumns[key]}
                          <Icon aria-hidden className="size-3" />
                        </Button>
                      </TableHead>
                    );
                  })}
                  <TableHead
                    scope="col"
                    title="All-time reported execution fees in USD"
                  >
                    Spot fees
                  </TableHead>
                  <TableHead scope="col" title="All-time platform fees in USDC">
                    Perps fees
                  </TableHead>
                  <TableHead scope="col">
                    <span className="sr-only">Payments</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="block lg:table-row-group">
                {rows.map((row) => (
                  <SetupRow key={row.id} row={row} email={email} />
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="p-6 text-center text-sm" role="status">
              {query.data.length ? (
                <>
                  <p>No setups match these filters.</p>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      filter({
                        setupSearch: "",
                        setupProduct: "",
                        setupStatus: "",
                      })
                    }
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                "No setups have been submitted."
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
