import { canonicalPartnerId, partnerOverride } from "../partners";
import type { LiquidityHubSwap } from "./types";

export type LHPartnerStats = {
  partnerId: string;
  partnerName: string;
  totalSwaps: number;
  totalUsd: number;
  successSwaps: number;
  failedSwaps: number;
};

export type LHPartnerWithId = {
  partnerId: string;
  partnerName: string;
};

export function getLHPartners(ids: string[]): LHPartnerWithId[] {
  const unique = new Set(
    ids
      .map((id) => canonicalPartnerId(id.trim().toLowerCase()))
      .filter(Boolean),
  );
  return [...unique]
    .sort()
    .map((partnerId) => ({
      partnerId,
      partnerName: partnerOverride(partnerId)?.name ?? partnerId,
    }));
}

function isSuccessSwap(swap: LiquidityHubSwap): boolean {
  const s = (swap.swapStatus ?? "").toLowerCase();
  return s === "success" || s === "succeeded";
}

export function swapsToPartnerStats(
  swaps: LiquidityHubSwap[],
  partnerId: string,
  partnerName: string,
): LHPartnerStats {
  let totalUsd = 0;
  let success = 0;
  let failed = 0;
  for (const swap of swaps) {
    const usd = swap.amountInUSD ?? swap.dollarValue2 ?? 0;
    totalUsd += typeof usd === "number" ? usd : 0;
    if (isSuccessSwap(swap)) success += 1;
    else failed += 1;
  }
  return {
    partnerId,
    partnerName,
    totalSwaps: swaps.length,
    totalUsd,
    successSwaps: success,
    failedSwaps: failed,
  };
}

export function swapBelongsToPartner(
  swap: LiquidityHubSwap,
  partnerId: string,
): boolean {
  return (
    canonicalPartnerId(swap.dex ?? "").toLowerCase() ===
    canonicalPartnerId(partnerId).toLowerCase()
  );
}

export function getLast7DaysDate(): Date {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  d.setHours(0, 0, 0, 0);
  return d;
}
