"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@orbs/ui/controls/input";
import { Button } from "@orbs/ui/controls/button";
import {
  InvestigationSelect,
  InvestigationSelectItem,
} from "@/components/investigation/investigation-controls";
import {
  portalHref,
  portalOptions,
  portalFilters,
  type PortalFilters,
} from "@/lib/portal-filters";

export function PortalFilterBar({ filters }: { filters: PortalFilters }) {
  const router = useRouter();
  const [draft, setDraft] = useState(filters);
  return (
    <form
      aria-label="Filter portal analytics"
      className="grid gap-3 rounded-xl bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(
          portalHref(draft, {
            search: draft.search.trim(),
            view:
              draft.search.trim() && draft.search !== filters.search
                ? "events"
                : draft.view,
          }),
          {
            scroll: false,
          },
        );
      }}
    >
      {filters.event && (
        <div className="col-span-full flex items-center gap-2 text-sm">
          Event: {filters.event}
          <Button asChild size="sm" variant="outline">
            <Link href={portalHref(filters, { event: "" })}>
              Clear event filter
            </Link>
          </Button>
        </div>
      )}
      {(["days", "product", "category", "outcome"] as const).map((key) => (
        <InvestigationSelect
          key={key}
          label={
            {
              days: "Period (UTC)",
              product: "Product",
              category: "Activity",
              outcome: "Outcome",
            }[key]
          }
          value={draft[key]}
          onChange={(value) => setDraft({ ...draft, [key]: value })}
        >
          {Object.entries(portalOptions[key]).map(([value, label]) => (
            <InvestigationSelectItem key={value} value={value}>
              {label}
            </InvestigationSelectItem>
          ))}
        </InvestigationSelect>
      ))}
      <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
        <label
          htmlFor="portal-search"
          className="text-xs font-medium text-muted-foreground"
        >
          Find a wallet, session, workspace, transaction, or event
        </label>
        <Input
          type="search"
          id="portal-search"
          placeholder="Enter an address, ID, name, or prefix"
          maxLength={128}
          value={draft.search}
          onChange={(e) => setDraft({ ...draft, search: e.target.value })}
        />
      </div>
      <div className="flex items-end gap-2">
        <Button type="submit">
          <Search aria-hidden />
          Apply filters
        </Button>
        <Button
          asChild
          variant="ghost"
          onClick={() => setDraft(portalFilters({}))}
        >
          <Link href="/partner-portal">Reset</Link>
        </Button>
      </div>
    </form>
  );
}
