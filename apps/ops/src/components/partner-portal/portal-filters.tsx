"use client";

import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@orbs/ui/controls/select";
import { Input } from "@orbs/ui/controls/input";
import { Button } from "@orbs/ui/controls/button";
import { FilterDrawer, type FilterBadge } from "@orbs/ui/filter-drawer";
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

const defaults = portalFilters({});
const selectKeys = ["product", "category", "outcome"] as const;
const labels = {
  product: "Product",
  category: "Activity",
  outcome: "Outcome",
  search: "Search",
  event: "Event",
};

export function PortalFilterBar({ filters }: { filters: PortalFilters }) {
  const router = useRouter();
  function apply(next: PortalFilters) {
    const search = next.search.trim();
    const view = search && search !== filters.search ? "events" : next.view;
    router.push(portalHref(next, { search, view }), { scroll: false });
  }

  const badges: FilterBadge[] = [];
  for (const key of [...selectKeys, "search", "event"] as const) {
    if (filters[key] === defaults[key]) continue;
    const label =
      key === "search" || key === "event"
        ? filters[key]
        : Object.entries(portalOptions[key]).find(
            ([value]) => value === filters[key],
          )?.[1];
    const value = label ?? filters[key];
    badges.push({
      key,
      label: `${labels[key]}: ${value}`,
      displayLabel: (
        <span className="text-xs">
          <span className="text-muted-foreground">{labels[key]} </span>
          <strong className="font-semibold text-foreground [overflow-wrap:anywhere]">
            {value}
          </strong>
        </span>
      ),
      onRemove: () => apply({ ...filters, [key]: defaults[key] }),
    });
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Select
        value={filters.days}
        onValueChange={(days) => apply({ ...filters, days })}
      >
        <SelectTrigger
          aria-label="Period (UTC)"
          className="w-fit gap-2 text-xs"
        >
          <CalendarDays aria-hidden className="size-4 text-muted-foreground" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start">
          {Object.entries(portalOptions.days).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FilterDrawer
        value={filters}
        clearValue={{ ...defaults, days: filters.days, view: filters.view }}
        onApply={apply}
        badges={badges}
        description="Filter Partner Portal analytics by product, activity, outcome, or search."
        emptyLabel=""
      >
        {(draft, setDraft) => (
          <>
            {selectKeys.map((key) => (
              <InvestigationSelect
                key={key}
                label={labels[key]}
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
            <div className="space-y-1.5">
              <label
                htmlFor="portal-search"
                className="block text-xs font-medium text-muted-foreground"
              >
                Find a wallet, session, workspace, transaction, or event
              </label>
              <Input
                type="search"
                id="portal-search"
                placeholder="Enter an address, ID, name, or prefix"
                maxLength={128}
                value={draft.search}
                onChange={(event) =>
                  setDraft({ ...draft, search: event.target.value })
                }
              />
            </div>
            {draft.event && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="break-all">Event: {draft.event}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDraft({ ...draft, event: "" })}
                >
                  Clear event filter
                </Button>
              </div>
            )}
          </>
        )}
      </FilterDrawer>
    </div>
  );
}
