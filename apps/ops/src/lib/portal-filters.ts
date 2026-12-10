export const portalOptions = {
  days: {
    "1": "Today",
    "7": "Last 7 days",
    "30": "Last 30 days",
    "90": "Last 90 days",
  },
  product: { all: "All products", spot: "Spot", perps: "Perps" },
  category: {
    all: "All activities",
    deposit: "Deposits & fees",
    setup: "Setup",
    wallet: "Wallet",
    app: "Visits",
    api: "API",
    runtime: "Runtime",
    query: "Queries",
  },
  outcome: {
    all: "All outcomes",
    request: "Requested",
    success: "Succeeded",
    failed: "Failed",
    rejected: "Rejected / cancelled",
    info: "Informational",
  },
};
export type PortalFilters = {
  days: string;
  product: string;
  category: string;
  outcome: string;
  view: string;
  event: string;
  search: string;
  page: number;
};
export const pageSize = 12;
export const maxPages = Math.floor(10000 / pageSize);
export function portalFilters(
  params: Record<string, string | string[] | undefined>,
): PortalFilters {
  function option(key: keyof typeof portalOptions, fallback: string) {
    const value = params[key];
    return typeof value === "string" && Object.hasOwn(portalOptions[key], value)
      ? value
      : fallback;
  }
  const page = Number(params.page);
  return {
    days: option("days", "7"),
    product: option("product", "all"),
    category: option("category", "all"),
    outcome: option("outcome", "all"),
    view:
      params.view === "activity" || params.view === "events" ? params.view : "",
    event:
      typeof params.event === "string" ? params.event.trim().slice(0, 128) : "",
    search:
      typeof params.search === "string"
        ? params.search.trim().slice(0, 128)
        : "",
    page:
      Number.isSafeInteger(page) && page >= 1 ? Math.min(page, maxPages) : 1,
  };
}
export function portalHref(
  filters: PortalFilters,
  changes: Partial<PortalFilters> = {},
) {
  const next = { ...filters, page: 1, ...changes };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(next))
    if (
      value &&
      !(key !== "search" && key !== "event" && value === "all") &&
      !(key === "days" && value === "7") &&
      !(key === "page" && value === 1)
    )
      query.set(key, String(value));
  return "/partner-portal" + (query.size ? "?" + query : "");
}
