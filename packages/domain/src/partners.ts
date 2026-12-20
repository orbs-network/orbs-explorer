import type { Partner } from "./types";

// Optional presentation and identity overrides. Only product data establishes membership.
const overrides = new Map<string, Partner>();
function override(
  id: string,
  name: string,
  website: string,
  ...aliases: string[]
) {
  const partner = { id, name, website, identifiers: [id, ...aliases] };
  for (const key of partner.identifiers)
    overrides.set(key.toLowerCase(), partner);
}

override("swapx", "SwapX", "https://swapx.fi");
override("h2finance", "H2Finance", "https://h2finance.io");
override("syncswap", "SyncSwap", "https://syncswap.xyz");
override("quickswap", "Quickswap", "https://quickswap.exchange/", "quick");
override("spookyswap", "Spookyswap", "https://spooky.fi/", "spooky");
override("lynex", "Lynex", "https://www.lynex.fi/");
override("thena", "Thena", "https://thena.fi/");
override("arbidex", "Arbidex", "https://arbidex.fi/");
override("chronos", "Chronos", "https://chronos.exchange/");
override("baseswap", "Baseswap", "https://baseswap.fi/");
override("pancakeswap", "PancakeSwap", "https://pancake.xyz/", "pancake");
override("sushiswap", "SushiSwap", "https://www.sushi.com");
override("dragonswap", "DragonSwap", "https://dragonswap.app", "dragon");
override("retro", "Retro", "https://retro.finance/");
override("fenix", "Fenix", "https://fenix.finance/");
override("teaFi", "Teafi", "https://app.tea-fi.com/");
override("sparkdex", "SparkDEX", "https://sparkdex.ai/", "spark");
override("blackhole", "Blackhole", "https://blackhole.fi/");
override("yowie", "Yowie", "https://mainnet.yowie.fi/#/?intro=true");
override("nami", "Nami", "https://nami.xyz/");
override("kodiak", "Kodiak", "https://kodiak.fi/");
override("pangolin", "Pangolin", "https://pangolin.fi/");
override("ring", "Ring", "https://ring.exchange/");

export function partnerOverride(id: string) {
  return overrides.get(id.trim().toLowerCase());
}

export function canonicalPartnerId(id: string) {
  return partnerOverride(id)?.id ?? id;
}

export function getPartner(id?: string) {
  if (!id) return undefined;
  return (
    partnerOverride(id) ?? {
      id,
      name: id,
      identifiers: [id],
      website: undefined,
    }
  );
}
