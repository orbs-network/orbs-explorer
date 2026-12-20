import { canonicalPartnerId } from "@orbs/domain/partners";

// Liquidity Hub production v1.13.11. Only apply the default split to
// confirmed deployments. An omitted chain list covers all supported chains.
type Split = { share: number; chains?: number[] };
const splits = new Map<string, Split>([
  ["quickswap", { share: 90, chains: [1, 137, 8453] }],
  ["sparkdex", { share: 90, chains: [14] }],
  ["ramses", { share: 90, chains: [42161] }],
  ["spookyswap", { share: 90, chains: [42161, 146, 8453] }],
  ["swapx", { share: 90, chains: [146] }],
  ["thena", { share: 90, chains: [56] }],
  ["nami", { share: 90 }],
  ["lynex", { share: 50 }],
  ["yowie", { share: 50 }],
  ["unknown", { share: 100 }],
  ["ef", { share: 0 }],
  ["ht", { share: 0 }],
  ["playground", { share: 0 }],
  ["utila", { share: 0 }],
  ["external", { share: 0 }],
]);

export function liquidityHubFees(partnerId: string, chains: number[] = []) {
  const split = splits.get(canonicalPartnerId(partnerId.trim()).toLowerCase());
  const partnerShare =
    split?.chains &&
    chains.length &&
    !chains.some((id) => split.chains?.includes(id))
      ? null
      : (split?.share ?? null);
  return {
    fixedBps: 0,
    partnerShare,
    userShare: partnerShare === null ? null : 100 - partnerShare,
  };
}
