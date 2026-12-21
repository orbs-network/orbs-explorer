import assert from "node:assert/strict";
import { test } from "node:test";
import { GET as adapterVersions } from "../apps/ops/src/app/(staff)/api/adapter-versions/route";
import { partnerLogOrigin } from "../apps/ops/src/lib/partner-log-origin";
import { LEGACY_TWAP_PARTNER_CHAINS } from "../packages/domain/src/twap/legacy-partner-chains";
import {
  deployments,
  deploymentPartner,
  getTwapProducts,
} from "../apps/ops/src/lib/twap-products";
import { getLegacyActivity } from "../apps/ops/src/lib/legacy-twap-activity";
import {
  buildPartnerIntegrations,
  scopePartnerIntegrations,
} from "../apps/ops/src/lib/partner-integrations";
import {
  buildPartnerActivityRows,
  tradingAppOutcome,
} from "../apps/ops/src/lib/trading-apps-table";
import { placementComparisonExport } from "../apps/ops/src/lib/placement-report-export";

test("the dashboard network directory matches every TWAP SDK deployment", () => {
  const listed = Object.entries(LEGACY_TWAP_PARTNER_CHAINS).flatMap(
    ([id, chains]) => chains.map((chain) => [id, chain]),
  );
  assert.deepEqual(
    listed.sort(),
    deployments
      .map((config) => [deploymentPartner(config), config.chainId])
      .sort(),
  );
});

const pancake = deployments.find(
  (entry) => entry.name === "PancakeSwap" && entry.chainId === 56,
)!;

test("adapter versions filter origins before selecting the latest log", async (t) => {
  const search = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, _init: RequestInit) =>
      Response.json({ _shards: { total: 1, failed: 0 }, hits: { hits: [] } }),
  );
  const response = await adapterVersions(
    new Request(
      "https://ops.example.org/api/adapter-versions?adapter=0x" +
        "1".repeat(40),
    ),
  );
  assert.deepEqual(await response.json(), { versions: {}, timestamp: null });
  const query = JSON.parse(String(search.mock.calls[0].arguments[1].body));
  assert.deepEqual(query.query.bool.must_not, partnerLogOrigin.must_not);
  assert.deepEqual(query.query.bool.filter[0], partnerLogOrigin.filter[0]);
});

test("Kibana keys identify legacy TWAP despite a configured adapter and keep migrated partners in Spot", async (t) => {
  const hit = (source: Record<string, string | number>) => ({
    hits: { hits: [{ _source: source }] },
  });
  const report = (source: Record<string, string | number>) => ({
    report: hit(source),
  });
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const query = JSON.parse(String(init.body));
      const filters =
        query.aggs.partners.filters.filters.pancakeswap.bool.should;
      assert.ok(
        filters.some(
          (item: { match_phrase: { partner: string } }) =>
            item.match_phrase.partner === "Orbs:TWAP:PancakeSwap",
        ),
      );
      const marked = query.aggs.swapEvents.aggs.marked;
      for (const feature of [marked, query.aggs.swapEvents.aggs.advanced]) {
        assert.equal(
          feature.aggs.partners.aggs.featureReport.aggs.report.top_hits.size,
          1,
        );
      }
      const [moduleFilter, productFilter] = marked.filter.bool.should;
      const moduleTerm = { term: { "module.keyword": "SWAP" } };
      assert.deepEqual(moduleFilter.bool.filter, [
        moduleTerm,
        { exists: { field: "origin.keyword" } },
      ]);
      assert.deepEqual(
        marked.aggs.partners.aggs.swapModule.filter,
        moduleFilter,
      );
      const originRule = moduleFilter.bool.must_not[0].regexp["origin.keyword"];
      for (const lookup of [
        query.aggs.spotVersions.aggs.versionReport,
        query.aggs.partners.aggs.legacy.aggs.versionReport,
        marked.aggs.partners.aggs.featureReport,
        query.aggs.swapEvents.aggs.advanced.aggs.partners.aggs.featureReport,
      ]) {
        assert.deepEqual(lookup.filter.bool.filter, [
          { exists: { field: "origin.keyword" } },
        ]);
        assert.deepEqual(
          lookup.filter.bool.must_not,
          moduleFilter.bool.must_not,
        );
      }
      const excluded = new RegExp(
        `^(?:${originRule.value})$`,
        originRule.case_insensitive ? "i" : "",
      );
      for (const origin of [
        "http://localhost:3007",
        "https://spot-v2.vercel.app",
        "https://SPOT-V2.vercel.app/path",
        "https://swap.orbs.network",
        "https://swap.orbs.network/",
      ])
        assert.ok(excluded.test(origin));
      for (const origin of [
        "https://dapp.quickswap.exchange",
        "https://localhost.example.com",
        "https://spot-v2.vercel.app.example.com",
      ])
        assert.ok(!excluded.test(origin));
      assert.deepEqual(productFilter.bool, {
        filter: { term: { "product.keyword": "swap" } },
        must_not: moduleTerm,
      });
      assert.equal(query.size, 0);
      return Response.json({
        _shards: { total: 1, failed: 0 },
        aggregations: {
          swapEvents: {
            advanced: {
              partners: {
                buckets: [
                  {
                    key: "quickswap",
                    featureReport: {
                      report: hit({
                        sdkVersion: "2.2.11",
                        reactSdkVersion: "2.2.10",
                      }),
                    },
                  },
                  { key: "pancakeswap" },
                ],
              },
            },
            marked: {
              partners: {
                buckets: [
                  {
                    key: "quick",
                    swapModule: { doc_count: 1 },
                    featureReport: {
                      report: hit({
                        sdkVersion: "2.2.17",
                        reactSdkVersion: "2.2.15",
                      }),
                    },
                  },
                  { key: "custom-dex", swapModule: { doc_count: 0 } },
                ],
              },
            },
          },
          spotVersions: {
            buckets: [
              {
                key: "quick",
                versionReport: report({
                  sdkVersion: "2.2.16",
                  reactSdkVersion: "2.2.14",
                }),
              },
              {
                key: "quickswap",
                versionReport: report({ uiVersion: "2.1.16" }),
              },
              {
                key: "agent",
                versionReport: report({
                  sdkVersion: "2.2.15",
                  uiVersion: "2.2.13",
                }),
              },
              {
                key: "new-app",
                spotActions: { doc_count: 1 },
                versionReport: report({ sdkVersion: "1.0" }),
              },
              {
                key: "external",
                versionReport: report({ uiVersion: "unknown" }),
              },
              {
                key: "spooky",
                versionReport: report({ uiVersion: "5.0.107" }),
              },
            ],
          },
          partners: {
            buckets: {
              pancakeswap: {
                legacy: {
                  last: { value: 100 },
                  versionReport: report({ twapVersion: 4 }),
                },
                spot: { last: { value: null } },
              },
              quickswap: {
                legacy: { last: { value: 110 } },
                spot: { last: { value: 100 } },
              },
            },
          },
        },
      });
    },
  );
  const { products, versions, swapModulePartners, features } =
    await getTwapProducts(new AbortController().signal);
  assert.equal(products["custom-dex"], "spot");
  assert.equal(products["new-app"], "spot");
  assert.equal(products.agent, undefined);
  assert.deepEqual(swapModulePartners, ["quickswap"]);
  assert.deepEqual(features.quickswap, ["Advanced orders", "Spot Swap"]);
  assert.deepEqual(features.pancakeswap, ["Advanced orders"]);
  assert.deepEqual(features["custom-dex"], ["Spot Swap"]);
  assert.equal(versions.quickswap.orders?.spotUi, "2.2.11");
  assert.equal(versions.quickswap.orders?.spotReact, "2.2.10");
  assert.equal(versions.quickswap.swap?.spotUi, "2.2.17");
  assert.equal(versions.quickswap.swap?.spotReact, "2.2.15");
  assert.equal(versions.agent.spotReact, "2.2.13");
  assert.equal(versions.external.spotReact, undefined);
  assert.equal(versions.spookyswap.spotReact, undefined);
  assert.equal(versions.spookyswap.twapUi, "5.0.107");
  const adapter = "0x1111111111111111111111111111111111111111";
  const { rows } = buildPartnerIntegrations(
    {
      56: {
        dex: {
          pancake: { adapter, type: "test", fee: adapter },
          quick: { adapter, type: "test", fee: adapter },
        },
      },
    },
    [],
    [],
    products,
    [],
    versions,
    { quickswap: [137, 8453] },
    swapModulePartners,
  );
  const scoped = scopePartnerIntegrations(
    rows,
    ["pancakeswap", "quickswap"],
    [],
  );
  assert.equal(scoped[0].versions?.twap, "4");
  assert.equal(scoped[1].versions?.spotUi, "2.2.16");
  assert.equal(scoped[1].versions?.spotReact, "2.2.14");
  assert.deepEqual(
    scoped.map((partner) => partner.products),
    [["TWAP (old)"], ["Spot"]],
  );
});

test("subgraph creation dates, fills and statuses drive the table and export", async (t) => {
  const end = 1800000000;
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, init: RequestInit) => {
      const { query } = JSON.parse(String(init.body));
      assert.ok(query.includes(pancake.twapAddress.toLowerCase()));
      if (query.includes("orderCreateds")) {
        assert.ok(query.includes(pancake.exchangeAddress.toLowerCase()));
        assert.ok(query.includes("0xb2bafe188fad927240038cc4fff2d771d8a58905"));
        return Response.json({
          data: {
            orderCreateds: [1, 2, 3, 4, 5].map((id) => ({
              Contract_id: String(id),
              blockTimestamp: end - (id === 5 ? 86401 : id),
              ask_srcAmount: "100",
              ask_deadline: end + (id === 4 ? -1 : 1),
              dollarValueIn: id === 1 ? "12.5" : id === 5 ? "21" : "0",
            })),
          },
        });
      }
      if (query.includes("statusNews"))
        return Response.json({
          data: { statusNews: [{ twapId: "2", status: "CANCELED" }] },
        });
      return Response.json({
        data: {
          orderFilleds: [
            { TWAP_id: 1, srcAmountIn: "55" },
            { TWAP_id: 1, srcAmountIn: "44" },
          ],
        },
      });
    },
  );
  const activity = await getLegacyActivity(
    [pancake],
    end,
    1,
    new AbortController().signal,
    true,
  );
  assert.deepEqual(
    activity.orders?.map(({ id, status }) => [id, status]),
    [
      ["1", "completed"],
      ["2", "cancelled"],
      ["3", "active"],
      ["4", "expired"],
    ],
  );
  assert.deepEqual(activity.outcomes, {
    completed: 1,
    active: 1,
    cancelled: 1,
    expired: 1,
  });
  assert.equal(activity.previousOrders, 1);
  assert.equal(activity.previousUsd, 21);
  assert.equal(activity.previousPriced, 1);
  assert.deepEqual(activity.outcomeValues?.completed, { priced: 1, usd: 12.5 });
  assert.equal(activity.pricedOrders, 1);
  const scoped = scopePartnerIntegrations(
    buildPartnerIntegrations(null).rows,
    ["pancakeswap"],
    ["56"],
  );
  const rows = buildPartnerActivityRows(scoped, [], end * 1000, {
    pancakeswap: activity,
  });
  assert.equal(rows[0].totalOrders, 4);
  assert.equal(tradingAppOutcome(rows[0], "failed"), undefined);
  const report = placementComparisonExport({
    rows,
    query: "period=1",
    snapshot: end * 1000,
    exportedAt: end * 1000,
    grouping: "apps",
    search: "",
  });
  assert.equal(report.rows[0].completed, 1);
  assert.equal(report.rows[0].placed_usd, 12.5);
  assert.equal(report.rows[0].failed, null);
});

test("a failed graph page cannot become a zero-order report", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ errors: [{ message: "offline" }] }),
  );
  await assert.rejects(
    getLegacyActivity([pancake], 1800000000, 7, new AbortController().signal),
  );
});
