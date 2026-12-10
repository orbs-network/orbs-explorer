import Link from "next/link";
import { Button } from "@orbs/ui/controls/button";
import { Badge } from "@orbs/ui/controls/badge";
import { JsonPreviewDialog } from "@orbs/ui/json-preview-dialog";
import { Panel } from "@/components/operations/primitives";
import {
  portalHref,
  pageSize,
  maxPages,
  type PortalFilters,
} from "@/lib/portal-filters";
import type { PortalAnalytics } from "@/lib/partner-portal-analytics";
import { PortalTable } from "./portal-table";

export function lookupLink(
  filters: PortalFilters,
  value: string,
  short = false,
) {
  const label =
    short && value.length > 18
      ? value.slice(0, 8) + "…" + value.slice(-6)
      : value;
  return (
    <Link
      title={value}
      className="text-primary hover:underline"
      href={portalHref(filters, { search: value, view: "events" })}
    >
      {label}
    </Link>
  );
}
export function PortalEvents({
  data,
  filters,
}: {
  data: PortalAnalytics;
  filters: PortalFilters;
}) {
  const pages = Math.min(maxPages, Math.ceil(data.total / pageSize));
  return (
    <Panel
      title="Event explorer"
      description="Newest events first. Select a wallet or session to filter the dashboard, or open Details to see the recorded fields."
    >
      <PortalTable
        label="Portal events"
        columns={[
          "Time (UTC)",
          "Event",
          "Outcome",
          "Product",
          "Wallet",
          "USDC",
          "Session",
          "Details",
        ]}
        rows={data.events.map(({ _id, _source: e, matched_queries }) => {
          const name = String(e.event ?? "Unknown event"),
            outcome = matched_queries?.includes("rejected")
              ? "rejected / cancelled"
              : String(
                  e.eventOutcome ??
                    (name.endsWith("-failed")
                      ? "failed"
                      : name.endsWith("-success")
                        ? "success"
                        : name.endsWith("-request")
                          ? "request"
                          : "—"),
                );
          return {
            key: _id,
            cells: [
              String(e.timestampIso ?? "")
                .replace("T", " ")
                .slice(0, 19),
              <div key="event">
                {name}
                {(e.reason || e.paymentState) && (
                  <div className="text-xs text-muted-foreground">
                    {String(e.reason ?? e.paymentState)}
                  </div>
                )}
              </div>,
              <Badge
                key="outcome"
                variant={outcome === "failed" ? "destructive" : "secondary"}
              >
                {outcome}
              </Badge>,
              e.product ?? "—",
              e.walletAddress
                ? lookupLink(filters, String(e.walletAddress), true)
                : "—",
              e.amountUsdc ?? "—",
              e.sessionId
                ? lookupLink(filters, String(e.sessionId), true)
                : "—",
              <JsonPreviewDialog
                key="details"
                title={name}
                description="Recorded portal event fields"
                data={e}
              >
                <Button variant="outline" size="sm">
                  Details
                </Button>
              </JsonPreviewDialog>,
            ],
          };
        })}
        empty="No events on this page."
      />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>
          {data.total.toLocaleString()} matching events · Page {filters.page} of{" "}
          {pages}
          {data.total > maxPages * pageSize
            ? " · Narrow filters for older events"
            : ""}
        </span>
        <div className="flex gap-2">
          {filters.page > 1 && (
            <Button asChild variant="outline" size="sm">
              <Link
                scroll={false}
                href={portalHref(filters, {
                  page: Math.min(pages, filters.page - 1),
                })}
              >
                Previous
              </Link>
            </Button>
          )}
          {filters.page < pages && (
            <Button asChild variant="outline" size="sm">
              <Link
                scroll={false}
                href={portalHref(filters, { page: filters.page + 1 })}
              >
                Next
              </Link>
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}
