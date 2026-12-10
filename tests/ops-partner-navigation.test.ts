import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSpotOverview } from "../apps/ops/src/lib/overview-data";
import type { ListOrder, SpotConfig } from "../packages/domain/src/twap/types";
import {
  PARTNER_TABS,
  PARTNER_VIEWS,
  getPartnerView,
  legacyPartnerOrdersHref,
  globalScopeHref,
  partnerHref,
  partnerOrdersHref,
  partnerOrdersTabHref,
  partnerScopeSearch,
  resolvePartnerId,
} from "../apps/ops/src/lib/partner-navigation";

test("24-hour period persists between global and partner views", () => {
  const query = "period=1&chain_id=137";
  for (const href of [
    globalScopeHref("/orders", query),
    partnerHref("sushiswap", query, "orders"),
  ]) {
    const url = new URL(href, "https://ops.example");
    assert.equal(url.searchParams.get("period"), "1");
    assert.equal(url.searchParams.get("chain_id"), "137");
  }
});

test("partner tabs start with Orders and retain Overview", () => {
  assert.deepEqual(
    PARTNER_TABS.map((tab) => tab.value),
    ["orders", "overview"],
  );
  const views = PARTNER_TABS.flatMap((tab) => [...tab.views]);
  const visible = PARTNER_VIEWS;
  assert.equal(views.length, visible.length);
  assert.equal(new Set(views).size, views.length);
  assert.deepEqual(new Set(views), new Set(visible.map((view) => view.value)));
  assert.equal(PARTNER_TABS[0].views[0], "orders");
  for (const tab of PARTNER_TABS) {
    for (const view of tab.views) {
      const url = new URL(
        partnerHref("sushiswap", "period=30&chain_id=42161", view),
        "https://ops.example",
      );
      assert.equal(getPartnerView(url.searchParams.get("view")), view);
      assert.equal(url.searchParams.get("period"), "30");
      assert.equal(url.searchParams.get("chain_id"), "42161");
    }
  }
});

test("partner IDs resolve registered aliases without changing configured custom IDs", () => {
  assert.equal(resolvePartnerId(" QUICK "), "quickswap");
  assert.equal(resolvePartnerId("Pancake"), "pancakeswap");
  assert.equal(resolvePartnerId("TEAFI"), "teaFi");
  assert.equal(resolvePartnerId("adapter-0xAbC123"), "adapter-0xabc123");
  assert.equal(resolvePartnerId(" CustomDex "), "CustomDex");
});

test("partner href keeps repeated networks and uses only the path for the app", () => {
  const href = partnerHref(
    "quick",
    "?period=all&chain_id=137&chain_id=42161&partner_id=lynex&partner_id=thena&show_inactive_partners=1&source=v1&search=hash&view=failures",
  );
  const url = new URL(href, "https://ops.example");
  assert.equal(url.pathname, "/partners/quickswap");
  assert.deepEqual(
    [...url.searchParams.entries()],
    [
      ["period", "all"],
      ["chain_id", "137"],
      ["chain_id", "42161"],
    ],
  );
});

test("partner URLs and navigation to All orders omit redundant app scope", () => {
  const search = "period=7&partner_id=kodiak&partner_id=thena";
  assert.equal(
    partnerHref("kodiak", search, "orders"),
    "/partners/kodiak?period=7&view=orders",
  );
  assert.equal(partnerHref("kodiak", ""), "/partners/kodiak");
  assert.equal(
    globalScopeHref("/orders", search, "kodiak"),
    "/orders?period=7",
  );
  // Internal scope remains explicit for table filtering and detail navigation.
  assert.deepEqual(partnerScopeSearch("kodiak", search).getAll("partner_id"), [
    "kodiak",
  ]);
});

test("All orders navigation clears a route partner while retaining date and networks", () => {
  const search =
    "period=30&chain_id=80094&chain_id=4663&partner_id=kodiak&partner_id=thena&view=orders&order_status=failed&order_hash=0xabc";
  const destination = new URL(
    globalScopeHref("/orders", search, "kodiak"),
    "https://ops.example",
  );
  assert.equal(destination.pathname, "/orders");
  assert.deepEqual(
    [...destination.searchParams],
    [
      ["period", "30"],
      ["chain_id", "80094"],
      ["chain_id", "4663"],
    ],
  );
  // Explicit app filters on global pages remain deliberate selections.
  const global = new URL(
    globalScopeHref("/orders", search),
    "https://ops.example",
  );
  assert.deepEqual(global.searchParams.getAll("partner_id"), [
    "kodiak",
    "thena",
  ]);
});

test("network filters normalize integers and discard duplicates and malformed IDs", () => {
  const params = partnerScopeSearch(
    "teaFi",
    "period=30&chain_id=000137&chain_id=137&chain_id=42161&chain_id=-1&chain_id=0&chain_id=1.5&chain_id=1e3&chain_id=0x89&chain_id=Infinity&chain_id=9007199254740992&chain_id=invalid",
  );
  assert.deepEqual(params.getAll("chain_id"), ["137", "42161", "0"]);
  assert.equal(params.get("partner_id"), "teaFi");
  assert.equal(params.get("period"), "30");
});

test("card-local networks override the global selection including an explicit empty selection", () => {
  const search = new URLSearchParams("period=7&chain_id=1&chain_id=10");
  const local = partnerHref("spark", search, "markets", [" 43114 ", "43114"]);
  const url = new URL(local, "https://ops.example");
  assert.deepEqual(url.searchParams.getAll("chain_id"), ["43114"]);
  assert.equal(url.searchParams.get("view"), "overview");
  assert.equal(url.searchParams.has("partner_id"), false);
  assert.deepEqual(
    partnerScopeSearch("spark", search, []).getAll("chain_id"),
    [],
  );
  assert.deepEqual(search.getAll("chain_id"), ["1", "10"]);
});

test("partner Orders links preserve the displayed scope and replace hidden list facets", () => {
  const search =
    "period=30&chain_id=137&chain_id=1&partner_id=thena&order_status=completed&order_errors=none&order_search=hidden&min_usd=1000&order_raw=1&view=failures";
  const href = partnerOrdersHref("QUICK", search, {
    status: "active",
    errors: "latest",
  });
  const url = new URL(href, "https://ops.example");
  assert.equal(url.pathname, "/partners/quickswap");
  assert.deepEqual(
    [...url.searchParams.entries()],
    [
      ["period", "30"],
      ["chain_id", "137"],
      ["chain_id", "1"],
      ["order_status", "active"],
      ["order_errors", "latest"],
      ["view", "orders"],
    ],
  );
  const network = new URL(
    partnerOrdersHref("QUICK", search, { status: "failed" }, ["0"]),
    "https://ops.example",
  );
  assert.deepEqual(network.searchParams.getAll("chain_id"), ["0"]);
  assert.equal(network.searchParams.get("order_status"), "failed");
  assert.equal(network.searchParams.has("order_errors"), false);
  assert.deepEqual(
    new URL(
      partnerOrdersHref("quick", search),
      "https://ops.example",
    ).searchParams.getAll("partner_id"),
    [],
  );
});

test("partner overdue links match only the canonical active deadline cohort", () => {
  const url = new URL(
    partnerOrdersHref("sushiswap", "period=7&chain_id=42161", {
      status: "active",
      deadline: "past",
    }),
    "https://ops.example",
  );
  assert.equal(url.searchParams.get("order_status"), "active");
  assert.equal(url.searchParams.get("order_deadline"), "past");
  assert.deepEqual(url.searchParams.getAll("chain_id"), ["42161"]);
  assert.equal(url.pathname, "/partners/sushiswap");
  assert.equal(url.searchParams.get("view"), "orders");
  assert.equal(url.searchParams.has("partner_id"), false);
});

test("partner review and chart selections keep their exact cohort inside the Orders tab", () => {
  const href = partnerOrdersTabHref("QUICK", {
    period: "all",
    chainIds: ["137", "0"],
    partnerIds: ["wrong-app"],
    query:
      "period=7&chain_id=1&partner_id=thena&order_status=active&order_deadline=past&order_set=selected-chart&order_since=2026-10-23T00%3A00%3A00Z&order_until=2026-10-24T00%3A00%3A00Z&source=v2&view=overview&unrelated=drop",
  });
  const url = new URL(href, "https://ops.example");
  assert.equal(url.pathname, "/partners/quickswap");
  assert.equal(url.searchParams.get("view"), "orders");
  assert.equal(url.searchParams.get("period"), "all");
  assert.deepEqual(url.searchParams.getAll("chain_id"), ["137", "0"]);
  assert.equal(url.searchParams.get("order_status"), "active");
  assert.equal(url.searchParams.get("order_deadline"), "past");
  assert.equal(url.searchParams.get("order_set"), "selected-chart");
  assert.equal(url.searchParams.get("order_since"), "2026-10-23T00:00:00Z");
  assert.equal(url.searchParams.get("order_until"), "2026-10-24T00:00:00Z");
  for (const key of ["partner_id", "source", "unrelated"])
    assert.equal(url.searchParams.has(key), false);
});

test("missing and invalid partner views default to Orders, preserving explicit Overview and legacy views", () => {
  assert.equal(getPartnerView("unknown"), "orders");
  assert.equal(getPartnerView("HEALTH"), "orders");
  assert.equal(getPartnerView(null), "orders");
  assert.equal(getPartnerView(), "orders");
  assert.equal(getPartnerView("overview"), "overview");
  assert.equal(getPartnerView("orders"), "orders");
  assert.equal(getPartnerView("charts"), "overview");
  assert.equal(getPartnerView("markets"), "overview");
  assert.equal(partnerScopeSearch("lynex", "period=365").has("period"), false);
  assert.equal(
    partnerHref("lynex", "view=health&unrelated=value"),
    "/partners/lynex",
  );
});

test("retired partner market views return to Overview with the same scope", () => {
  for (const view of ["markets", "routes", "tokens"] as const) {
    const url = new URL(
      partnerHref(
        "quick",
        "period=30&chain_id=137&chain_id=1&partner_id=thena",
        view,
      ),
      "https://ops.example",
    );
    assert.equal(url.pathname, "/partners/quickswap");
    assert.equal(getPartnerView(view), "overview");
    assert.equal(url.searchParams.get("view"), "overview");
    assert.equal(url.searchParams.get("period"), "30");
    assert.deepEqual(url.searchParams.getAll("chain_id"), ["137", "1"]);
    assert.equal(url.searchParams.has("partner_id"), false);
  }
});

test("unknown adapter IDs and configured custom IDs produce local encoded links", () => {
  assert.equal(
    partnerHref("ADAPTER-0xAbC", "period=30", "failures"),
    "/partners/adapter-0xabc?period=30&view=orders&order_status=failed",
  );
  const custom = "Custom / Dex?view=health#section";
  const url = new URL(partnerHref(custom, ""), "https://ops.example");
  assert.equal(url.origin, "https://ops.example");
  assert.equal(
    decodeURIComponent(url.pathname.slice("/partners/".length)),
    custom,
  );
  assert.equal(url.searchParams.has("partner_id"), false);
  assert.equal(url.searchParams.has("view"), false);
  assert.equal(url.hash, "");
});

test("global navigation carries only canonical global scope and honors route ownership", () => {
  const search =
    "period=30&chain_id=137&chain_id=43114&partner_id=quick&partner_id=quickswap&partner_id=thena&view=orders&source=v2&show_inactive_partners=1";
  assert.equal(
    globalScopeHref("/health", search),
    "/health?period=30&chain_id=137&chain_id=43114&partner_id=quickswap&partner_id=thena",
  );
  assert.equal(
    globalScopeHref("/orders/0x123", search, "TEAFI"),
    "/orders/0x123?period=30&chain_id=137&chain_id=43114",
  );
  assert.equal(globalScopeHref("/", "invalid=ignored"), "/");
});

test("leaving a partner never adds its route identity to global filters", () => {
  const search =
    "period=30&chain_id=137&chain_id=42161&partner_id=kodiak&view=orders";
  for (const destination of [
    "/orders",
    "/charts",
    "/markets",
    "/performance",
  ]) {
    const url = new URL(
      globalScopeHref(destination, search, "kodiak"),
      "https://ops.example",
    );
    assert.equal(url.searchParams.has("partner_id"), false);
    assert.equal(url.searchParams.get("period"), "30");
    assert.deepEqual(url.searchParams.getAll("chain_id"), ["137", "42161"]);
  }
  // A deliberately selected app filter on another global page is retained.
  assert.equal(
    new URL(
      globalScopeHref("/orders", search),
      "https://ops.example",
    ).searchParams.get("partner_id"),
    "kodiak",
  );
});

test("Overview navigation clears every query filter from global and partner pages", () => {
  const search = new URLSearchParams(
    "period=30&chain_id=137&chain_id=42161&partner_id=kodiak&order_status=failed&order_search=usdc&order_swapper=0xabc&view=orders&source=v2&app_search=sushi",
  );
  const original = search.toString();
  for (const query of [original, search]) {
    assert.equal(globalScopeHref("/spot", query), "/spot");
    assert.equal(globalScopeHref("/spot", query, "kodiak"), "/spot");
  }
  assert.equal(search.toString(), original);
});

test("global navigation refuses external URLs and ambiguous local paths", () => {
  for (const path of [
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "/health?view=orders",
    "/health#section",
    "/\nexample.com",
  ]) {
    assert.throws(() => globalScopeHref(path, ""), TypeError);
  }
});

const snapshot = Date.parse("2026-10-21T12:00:00Z");
const config = {
  "137": {
    dex: {
      quick: { adapter: "quick-adapter" },
      thena: { adapter: "thena-adapter" },
      CustomDex: { adapter: "custom-adapter" },
    },
  },
  "1": { dex: { quickswap: { adapter: "quick-ethereum" } } },
} as unknown as SpotConfig;

function order(
  hash: string,
  adapter: string,
  chainId = 137,
  timestamp = "2026-10-21T10:00:00Z",
): ListOrder {
  return {
    hash,
    exchangeAdapter: adapter,
    inputToken: "0xaaa",
    outputToken: "0xbbb",
    totalUSDAmount: "10",
    timestamp,
    metadata: { status: "completed", displayOnlyStatus: "SUCCEEDED" },
    order: { witness: { chainId } },
  } as ListOrder;
}

test("partner scope isolates orders, cards and aggregates from conflicting URL partners", () => {
  const scope = partnerScopeSearch(
    "QUICK",
    "period=30&chain_id=137&partner_id=thena&partner_id=CustomDex",
  );
  const view = buildSpotOverview({
    allOrders: [
      order("quick-polygon", "quick-adapter"),
      order("quick-ethereum", "quick-ethereum", 1),
      order("thena", "thena-adapter"),
      order("custom", "custom-adapter"),
      order("unknown", "unconfigured-adapter"),
    ],
    config,
    updatedAt: snapshot,
    days: 30,
    chainIds: scope.getAll("chain_id"),
    partnerIds: scope.getAll("partner_id"),
  });
  assert.deepEqual(
    view.orders.map((item) => item.hash),
    ["quick-polygon"],
  );
  assert.deepEqual(
    view.partnerCards.map((card) => card.partnerId),
    ["quickswap"],
  );
  assert.deepEqual(
    view.networkActivity.map((chain) => chain.chainId),
    [137],
  );
  assert.equal(
    view.stats.reduce((sum, stat) => sum + stat.totalOrders, 0),
    1,
  );
  assert.equal(
    view.stats.reduce((sum, stat) => sum + stat.totalUsd, 0),
    10,
  );
});

test("configured custom partners retain their own identity and empty-period card", () => {
  const scope = partnerScopeSearch("CustomDex", "partner_id=quickswap");
  const view = buildSpotOverview({
    allOrders: [
      order("old-custom", "custom-adapter", 137, "2026-09-01T10:00:00Z"),
      order("recent-quick", "quick-adapter"),
    ],
    config,
    updatedAt: snapshot,
    days: 7,
    partnerIds: scope.getAll("partner_id"),
  });
  assert.deepEqual(view.orders, []);
  assert.deepEqual(
    view.partnerCards.map((card) => card.partnerId),
    ["CustomDex"],
  );
  assert.equal(view.partnerCards[0].chains[0].stats.totalOrders, 0);
  assert.equal(view.partnerCards[0].chains[0].stats.totalUsd, 0);
});

test("historical unknown adapters resolve independently of current period activity", () => {
  const scope = partnerScopeSearch(
    "ADAPTER-Unconfigured-Adapter",
    "partner_id=quickswap&period=7",
  );
  const allOrders = [
    order("old-unknown", "UNCONFIGURED-ADAPTER", 137, "2026-09-01T10:00:00Z"),
    order("recent-quick", "quick-adapter"),
  ];
  const input = {
    allOrders,
    config,
    updatedAt: snapshot,
    partnerIds: scope.getAll("partner_id"),
  };
  const current = buildSpotOverview({ ...input, days: 7 });
  assert.deepEqual(current.orders, []);
  assert.ok(
    current.partnerOptions.some(
      (option) => option.value === "adapter-unconfigured-adapter",
    ),
  );
  assert.equal(
    current.partnerCards[0].partnerId,
    "adapter-unconfigured-adapter",
  );
  assert.equal(current.networkActivity[0].chainId, 137);
  assert.equal(current.networkActivity[0].orders.length, 0);
  const history = buildSpotOverview(input);
  assert.deepEqual(
    history.orders.map((item) => item.hash),
    ["old-unknown"],
  );
  assert.deepEqual(
    history.partnerCards.map((card) => card.partnerId),
    ["adapter-unconfigured-adapter"],
  );
  assert.equal(
    history.stats.reduce((sum, stat) => sum + stat.totalOrders, 0),
    1,
  );
});

test("the network-not-provided bucket survives partner navigation and isolates its orders", () => {
  const scope = partnerScopeSearch(
    "ADAPTER-unknown-adapter",
    "chain_id=0&chain_id=0",
  );
  assert.deepEqual(scope.getAll("chain_id"), ["0"]);
  const view = buildSpotOverview({
    allOrders: [
      order("known", "quick-adapter"),
      order("unattributed", "unknown-adapter", 0),
    ],
    config,
    updatedAt: snapshot,
    chainIds: scope.getAll("chain_id"),
    partnerIds: scope.getAll("partner_id"),
  });
  assert.deepEqual(
    view.orders.map((record) => record.hash),
    ["unattributed"],
  );
  assert.equal(
    new URL(
      partnerHref("quick", "chain_id=0"),
      "https://ops.example",
    ).searchParams.get("chain_id"),
    "0",
  );
});

test("old adapter links resolve to the named app using only matching networks", () => {
  const adapter = "0x426ec4bc0d58B80959CDE77576a1942dd40592Fa";
  const catalog = {
    "43114": {
      partnerAdapters: [
        { partnerId: "blackhole", partnerName: "Blackhole", adapter },
      ],
    },
  } as SpotConfig;
  assert.equal(
    resolvePartnerId(`ADAPTER-${adapter}`, catalog, ["43114"]),
    "blackhole",
  );
  assert.equal(
    resolvePartnerId(`adapter-${adapter}`, catalog, ["137"]),
    `adapter-${adapter.toLowerCase()}`,
  );
  assert.equal(resolvePartnerId(`adapter-${adapter}`, catalog), "blackhole");
});

test("retired partner execution links use Orders with explicit placement scope", () => {
  for (const view of ["health", "progress", "failures", "lookup"]) {
    const url = new URL(
      legacyPartnerOrdersHref("quick", `period=7&chain_id=137&view=${view}`)!,
      "https://ops.example",
    );
    assert.equal(url.pathname, "/partners/quickswap");
    assert.equal(url.searchParams.get("view"), "orders");
    assert.equal(url.searchParams.has("partner_id"), false);
    assert.equal(url.searchParams.get("chain_id"), "137");
    assert.equal(
      url.searchParams.get("period"),
      ["health", "progress"].includes(view) ? "all" : "7",
    );
    assert.equal(
      url.searchParams.get("order_status"),
      view === "failures" ? "failed" : view === "lookup" ? null : "active",
    );
  }
  const href = legacyPartnerOrdersHref(
    "quick",
    "view=progress&progress_scope=all&active_scope=placement&period=30",
  )!;
  const params = new URL(href, "https://ops.example").searchParams;
  assert.equal(params.get("period"), "30");
  assert.equal(params.has("order_status"), false);
  for (const view of ["activity", "outcomes", "networks", "charts"])
    assert.equal(getPartnerView(view), "overview");
  assert.equal(
    legacyPartnerOrdersHref("quick", "view=orders&order_status=failed"),
    undefined,
  );
});
