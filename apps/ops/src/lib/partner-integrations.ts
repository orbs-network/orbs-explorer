import type { SwapActivity } from "../hooks/use-liquidity-hub-partners";
import { partnerOverride } from "@orbs/domain/partners";
import { LEGACY_TWAP_PARTNER_CHAINS } from "@orbs/domain/twap/legacy-partner-chains";
import { getSpotPartnerIdentity } from "@orbs/domain/twap/partner-catalog";
import type { SpotConfig } from "@orbs/domain/twap/types";
import { getChainLogo, getChainName } from "@orbs/domain/utils/utils";
import type { FilterOption } from "@orbs/ui/filter-combobox";
import type {
  PartnerVersions,
  ProductEvidence,
  TradingFeature,
} from "./twap-products";
import { buildAdapterRegistry } from "./adapter-registry";

export const PRODUCTS = {
  spot: "Spot",
  twap: "TWAP (old)",
  liquidityHub: "Liquidity Hub",
} as const;

export const PRODUCT_KEYS = Object.keys(PRODUCTS) as (keyof typeof PRODUCTS)[];

const internalPartnerIds = new Set(["agent", "external", "launch"]);

export type PartnerIntegration = {
  internal: boolean;
  swapActivity: SwapActivity[];
  id: string;
  name: string;
  website?: string;
  aliases: string[];
  versions?: PartnerVersions;
  features?: TradingFeature[];
  reportedProduct?: "spot" | "twap";
  spot: Set<number>;
  catalog: Set<number>;
  twap: Set<number>;
  liquidityHub: Set<number>;
};

export function buildPartnerIntegrations(
  config: SpotConfig | null,
  spotPartners: FilterOption[] = [],
  spotNetworks: FilterOption[] = [],
  evidence: ProductEvidence = {},
  observed: {
    partnerId: string;
    partnerName: string;
    chains: { chainId: number }[];
  }[] = [],
  versions: Record<string, PartnerVersions> = {},
  liquidityHubPartners: Record<string, number[]> = {},
  swapModulePartners: string[] = [],
  features: Record<string, TradingFeature[]> = {},
  swaps: SwapActivity[] = [],
) {
  const spotOnly = new Set(
    swapModulePartners.map(
      (id) => getSpotPartnerIdentity(id, config).partnerId,
    ),
  );
  const partners = new Map<string, PartnerIntegration>();
  const networks = new Map(spotNetworks.map((item) => [item.value, item]));
  const options = new Map(spotPartners.map((item) => [item.value, item]));
  function addNetwork(chainId: number) {
    const value = String(chainId);
    if (!networks.has(value))
      networks.set(value, {
        value,
        chainId,
        label: getChainName(chainId) ?? `Network ${chainId}`,
        logo: getChainLogo(chainId),
      });
  }

  function partner(id: string) {
    const key = getSpotPartnerIdentity(id, config).partnerId;
    let row = partners.get(key);
    if (!row) {
      const metadata = partnerOverride(key);
      row = {
        id: key,
        swapActivity: [],
        internal: internalPartnerIds.has(key.toLowerCase()),
        name: metadata?.name ?? options.get(key)?.label ?? key,
        website: metadata?.website,
        aliases: metadata?.identifiers ?? [key],
        reportedProduct: evidence[key] ?? evidence[key.toLowerCase()],
        features: features[key] ?? features[key.toLowerCase()],
        versions: versions[key] ?? versions[key.toLowerCase()],
        spot: new Set(),
        catalog: new Set(),
        twap: new Set(),
        liquidityHub: new Set(),
      };
      partners.set(key, row);
      options.set(key, { value: key, label: row.name });
    }
    return row;
  }

  for (const id of Object.keys(evidence)) partner(id);
  for (const id of Object.keys(features)) partner(id);
  for (const entry of buildAdapterRegistry(config).registrations) {
    // The service also publishes a local Anvil chain with wildcard Spot adapters.
    if (
      entry.chainId === 31337 ||
      /^(localtestswap|mockexchange)$/i.test(entry.partner.id)
    )
      continue;
    const row = partner(entry.partner.id);
    // Current registrations retain the raw DEX key, even for aliased IDs.
    const dex =
      entry.source === "current"
        ? config?.[entry.chainId]?.dex?.[entry.partner.name]
        : undefined;
    if (typeof dex?.name === "string" && dex.name.trim()) {
      row.name = dex.name.trim();
      options.set(row.id, { value: row.id, label: row.name });
    }
    if (typeof dex?.website === "string" && URL.canParse(dex.website)) {
      const url = new URL(dex.website);
      if (url.protocol === "https:" && !url.username && !url.password)
        row.website = url.href;
    }
    if (row.reportedProduct === "twap") continue;
    const source = entry.source === "current" ? "spot" : "catalog";
    row[source].add(entry.chainId);
    addNetwork(entry.chainId);
  }
  // Keep Spot placements from unregistered adapters in the comparison, even
  // when the partner catalog is offline or lacks a matching address.
  for (const card of observed) {
    if (!card.partnerId.startsWith("adapter-")) continue;
    const row = partner(card.partnerId);
    row.name = `Unidentified (${card.partnerName})`;
    options.set(row.id, { value: row.id, label: row.name });
    for (const chain of card.chains) {
      row.spot.add(chain.chainId);
      addNetwork(chain.chainId);
    }
  }
  for (const [product, deployments] of [
    ["twap", LEGACY_TWAP_PARTNER_CHAINS],
    ["liquidityHub", liquidityHubPartners],
  ] as const) {
    for (const [id, chainIds] of Object.entries(deployments)) {
      const row = partner(id);
      if (product === "liquidityHub" && spotOnly.has(row.id)) continue;
      // Migration applies to the whole partner, before network or period filtering.
      if (
        product === "twap" &&
        (row.reportedProduct === "spot" || row.spot.size)
      )
        continue;
      for (const chainId of chainIds) {
        row[product].add(chainId);
        addNetwork(chainId);
      }
    }
  }
  for (const entry of swaps) {
    partner(entry.partnerId).swapActivity.push(entry);
    addNetwork(entry.chainId);
  }
  const rows = [...partners.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const byLabel = (a: FilterOption, b: FilterOption) =>
    a.label.localeCompare(b.label);
  return {
    rows,
    partnerOptions: [...options.values()].sort(byLabel),
    networkOptions: [...networks.values()].sort(byLabel),
  };
}

export function scopePartnerIntegrations(
  rows: PartnerIntegration[],
  partnerIds: string[],
  chainIds: string[],
) {
  const partners = new Set(partnerIds);
  const chains = new Set(chainIds.map(Number));
  const selected = (ids: Set<number>) =>
    chains.size ? [...ids].filter((id) => chains.has(id)) : [...ids];
  return rows.flatMap((row) => {
    if (partners.size && !partners.has(row.id)) return [];
    const spot = selected(row.spot);
    const catalog = selected(row.catalog).filter((id) => !row.spot.has(id));
    const swapActivity = row.swapActivity.filter(
      (entry) => !chains.size || chains.has(entry.chainId),
    );
    const twap = selected(row.twap);
    const liquidityHub = selected(row.liquidityHub);
    if (
      chains.size &&
      !spot.length &&
      !catalog.length &&
      !twap.length &&
      !liquidityHub.length &&
      !swapActivity.length
    )
      return [];
    const products: (typeof PRODUCTS)[keyof typeof PRODUCTS][] =
      row.spot.size || row.reportedProduct === "spot"
        ? [PRODUCTS.spot]
        : [
            ...(twap.length || row.reportedProduct === "twap"
              ? [PRODUCTS.twap]
              : []),
          ];
    const sources = products.length
      ? [
          row.id.startsWith("adapter-")
            ? "Spot order history"
            : row.reportedProduct
              ? "UI logs"
              : "Deployment catalog",
        ]
      : [];
    if (liquidityHub.length) {
      products.push(PRODUCTS.liquidityHub);
      sources.push("Liquidity Hub server logs");
    }
    const productSource = sources.join(" and ") || null;
    return [
      {
        ...row,
        spot,
        catalog,
        twap,
        liquidityHub,
        swapActivity,
        products,
        productSource,
      },
    ];
  });
}

export type ScopedPartnerIntegration = ReturnType<
  typeof scopePartnerIntegrations
>[number];
