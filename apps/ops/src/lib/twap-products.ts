import { Configs, type Config } from "@orbs-network/twap-sdk";
import { TWAP_ELASTIC_CLIENT_URL } from "@orbs/domain/consts";
import { partnerOverride } from "@orbs/domain/partners";
import { getSpotPartnerIdentity } from "@orbs/domain/twap/partner-catalog";

const aliases: Record<string, string> = {
  Sushi: "sushiswap",
  OmniBase: "omni",
  OmniArb: "omni",
  BlackholeAvax: "blackhole",
  NewEraBnb: "newera",
};

export function deploymentPartner(config: Config) {
  const key = config.partner.replace(/^Orbs:TWAP:/, "");
  return aliases[key] ?? getSpotPartnerIdentity(key).partnerId;
}

export const deployments = Object.values(Configs);
const keys = new Map<string, Set<string>>();
for (const deployment of deployments) {
  const id = deploymentPartner(deployment);
  const names =
    keys.get(id) ?? new Set(partnerOverride(id)?.identifiers ?? [id]);
  names.add(deployment.partner);
  if (id === "pancakeswap") names.add("pancakswap");
  keys.set(id, names);
}

const reactFields = [
  "reactSdkVersion",
  "reactsdkversion",
  "spotreactsdkversion",
];

function latestReport(fields: string[]) {
  return {
    top_hits: {
      size: 1,
      sort: [{ timestamp: "desc" }],
      _source: fields,
    },
  };
}

// Use Kibana's partner:"key" filter for each integration. The old SDK writes
// Orbs:TWAP:<name>, while Spot clients share this index and use short keys.
function productQuery() {
  const versionFields = ["sdkVersion", "uiVersion", ...reactFields];
  const featureReport = {
    filter: {
      bool: {
        should: versionFields.map((field) => ({ exists: { field } })),
        minimum_should_match: 1,
      },
    },
    aggs: { report: latestReport(versionFields) },
  };
  const swapModule = { term: { "module.keyword": "SWAP" } };
  const partnerSwapModule = {
    bool: {
      filter: [swapModule, { exists: { field: "origin.keyword" } }],
      must_not: [
        {
          regexp: {
            "origin.keyword": {
              value:
                "(https?://)?(localhost|swap[.]orbs[.]network)(:[0-9]+)?(/.*)?",
              case_insensitive: true,
            },
          },
        },
      ],
    },
  };
  const actions = {
    terms: { "action.keyword": ["module-import", "create order"] },
  };
  return {
    size: 0,
    query: {
      bool: {
        should: [
          actions,
          { term: { "eventName.keyword": "configuration.loaded" } },
        ],
      },
    },
    aggs: {
      // SWAP markers can occur on any UI event, independently of the action
      // filters used to recover legacy product and version information.
      swapEvents: {
        global: {},
        aggs: {
          advanced: {
            filter: {
              bool: {
                should: [
                  {
                    terms: {
                      "module.keyword": [
                        "TWAP",
                        "LIMIT",
                        "TAKE_PROFIT",
                        "STOP_LOSS",
                      ],
                    },
                  },
                  { term: { "product.keyword": "advanced" } },
                ],
                minimum_should_match: 1,
              },
            },
            aggs: {
              partners: {
                terms: { field: "partner.keyword", size: 10000 },
                aggs: { featureReport },
              },
            },
          },
          marked: {
            filter: {
              bool: {
                should: [
                  partnerSwapModule,
                  {
                    bool: {
                      filter: { term: { "product.keyword": "swap" } },
                      must_not: swapModule,
                    },
                  },
                ],
                minimum_should_match: 1,
              },
            },
            aggs: {
              partners: {
                terms: { field: "partner.keyword", size: 10000 },
                aggs: {
                  swapModule: { filter: partnerSwapModule },
                  featureReport,
                },
              },
            },
          },
        },
      },
      // Spot also accepts custom partner IDs outside the deployment catalog.
      spotVersions: {
        terms: {
          field: "partner.keyword",
          exclude: "Orbs:TWAP:.*",
          size: 500,
          order: { last: "desc" },
        },
        aggs: {
          last: { max: { field: "timestamp" } },
          // Short IDs without a legacy deployment need no pre-registered filter.
          spotActions: {
            filter: {
              bool: {
                filter: [actions],
                should: ["spotVersion", "sdkVersion", "adapter"].map(
                  (field) => ({ exists: { field } }),
                ),
                minimum_should_match: 1,
              },
            },
          },
          report: latestReport(versionFields),
        },
      },
      partners: {
        filters: {
          filters: Object.fromEntries(
            [...keys].map(([id, names]) => [
              id,
              {
                bool: {
                  // Configuration events supply versions only.
                  filter: [actions],
                  should: [...names].map((partner) => ({
                    match_phrase: { partner },
                  })),
                  minimum_should_match: 1,
                },
              },
            ]),
          ),
        },
        aggs: {
          legacy: {
            filter: {
              bool: {
                must_not: ["spotVersion", "sdkVersion", "adapter"].map(
                  (field) => ({ exists: { field } }),
                ),
              },
            },
            aggs: {
              last: { max: { field: "timestamp" } },
              report: latestReport(["twapVersion"]),
            },
          },
          spot: {
            filter: {
              bool: {
                should: ["spotVersion", "sdkVersion", "adapter"].map(
                  (field) => ({ exists: { field } }),
                ),
                minimum_should_match: 1,
              },
            },
            aggs: { last: { max: { field: "timestamp" } } },
          },
        },
      },
    },
  };
}

export type ProductEvidence = Record<string, "spot" | "twap">;

export type SpotVersions = {
  spotUi?: string;
  spotReact?: string;
  twapUi?: string;
};

export type PartnerVersions = SpotVersions & {
  twap?: string;
  orders?: SpotVersions;
  swap?: SpotVersions;
};

export type TradingFeature = "Advanced orders" | "Spot Swap";

export type ProductReport = {
  features: Record<string, TradingFeature[]>;
  products: ProductEvidence;
  swapModulePartners: string[];
  versions: Record<string, PartnerVersions>;
};

function version(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return;
  const text = String(value).trim();
  if (text && !/^(unknown|0)$/i.test(text)) return text;
}

function spotVersions(event: Record<string, unknown>): SpotVersions {
  // Both twap-ui 5.x and early spot-react builds used uiVersion.
  const ui = version(event.uiVersion);
  const twapUi = !event.sdkVersion && ui?.startsWith("5.") ? ui : undefined;
  const react = reactFields.map((field) => version(event[field])).find(Boolean);
  return {
    spotUi: version(event.sdkVersion),
    spotReact: react ?? (twapUi ? undefined : ui),
    twapUi,
  };
}

export async function getTwapProducts(
  signal: AbortSignal,
): Promise<ProductReport> {
  const index = process.env.SPOT_UI_LOGS_INDEX_URL || TWAP_ELASTIC_CLIENT_URL;
  const response = await fetch(`${index.replace(/\/$/, "")}/_search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(productQuery()),
    next: { revalidate: 300 },
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error("Product logs unavailable");
  const data = await response.json();
  const buckets = data.aggregations?.partners?.buckets;
  if (!data._shards?.total || data._shards.failed || data.timed_out || !buckets)
    throw new Error("Incomplete product logs");
  const products: ProductEvidence = Object.create(null);
  const features: ProductReport["features"] = Object.create(null);
  const swapModulePartners = new Set<string>();
  const versions: Record<string, PartnerVersions> = Object.create(null);
  // Newest first so aliases such as quick and quickswap share one report.
  for (const bucket of data.aggregations.spotVersions?.buckets ?? []) {
    const id = getSpotPartnerIdentity(bucket.key).partnerId;
    if (!keys.has(id) && bucket.spotActions?.doc_count > 0)
      products[id] = "spot";
    if (versions[id]) continue;
    const event = bucket.report.hits.hits[0]?._source;
    if (!event) continue;
    versions[id] = spotVersions(event);
  }
  const events = data.aggregations.swapEvents;
  for (const [feature, aggregation] of [
    ["Advanced orders", events.advanced],
    ["Spot Swap", events.marked],
  ] as const) {
    if (aggregation.partners.sum_other_doc_count)
      throw new Error("Incomplete partner feature list");
    const latest = new Map<string, number>();
    for (const { key, swapModule, featureReport } of aggregation.partners
      .buckets) {
      const name = String(key).replace(/^Orbs:TWAP:/i, "");
      const id = aliases[name] ?? getSpotPartnerIdentity(name).partnerId;
      if (!id) continue;
      const hit = featureReport?.report.hits.hits[0];
      const time = Number(hit?.sort?.[0] ?? 0);
      if (hit?._source && time > (latest.get(id) ?? -1)) {
        const report = spotVersions(hit._source);
        if (Object.values(report).some(Boolean)) {
          latest.set(id, time);
          (versions[id] ??= {})[feature === "Spot Swap" ? "swap" : "orders"] =
            report;
        }
      }
      const list = (features[id] ??= []);
      if (!list.includes(feature)) list.push(feature);
      if (feature === "Spot Swap") {
        products[id] = "spot";
        if (swapModule.doc_count > 0) swapModulePartners.add(id);
      }
    }
  }

  for (const id of keys.keys()) {
    if (products[id] === "spot") continue;
    const legacy = buckets[id]?.legacy?.last?.value;
    const spot = buckets[id]?.spot?.last?.value;
    if (!spot && !legacy) continue;
    if (spot && spot >= (legacy ?? 0)) {
      products[id] = "spot";
    } else {
      products[id] = "twap";
      const event = buckets[id].legacy.report?.hits.hits[0]?._source;
      versions[id] = { twap: version(event?.twapVersion) };
    }
  }
  return {
    products,
    versions,
    features,
    swapModulePartners: [...swapModulePartners],
  };
}
