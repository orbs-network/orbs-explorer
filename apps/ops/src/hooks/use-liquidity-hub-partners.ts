import { useQuery } from "@tanstack/react-query";

export function useLiquidityHubPartners(enabled = true) {
  return useQuery({
    queryKey: ["liquidity-hub", "partners"],
    enabled,
    staleTime: 300_000,
    queryFn: async ({ signal }): Promise<Record<string, number[]>> => {
      const response = await fetch("/api/liquidity-hub/partners", { signal });
      if (!response.ok)
        throw new Error("Liquidity Hub server logs unavailable");
      return response.json();
    },
  });
}

export type SwapActivity = {
  partnerId: string;
  chainId: number;
  count: number;
  pending: number;
  successful: number;
  failed: number;
  last: number;
  usd?: number;
  priced?: number;
  previous?: { count: number; usd: number; priced: number };
  values?: Record<
    "successful" | "pending" | "failed",
    { usd: number; priced: number }
  >;
  failures?: { reason: string; count: number }[];
};

export function useSwapActivity(period: string, end: number) {
  return useQuery<{ activity: SwapActivity[]; end: number }>({
    queryKey: ["liquidity-hub", "swap-snapshot", period, end],
    enabled: end > 0,
    // Snapshot timestamps change on every poll. Never reuse another period's totals.
    placeholderData: (previous, query) =>
      end > 0 && query?.queryKey[2] === period ? previous : undefined,
    staleTime: 300000,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ period, end: String(end) });
      const response = await fetch(`/api/liquidity-hub/partners?${params}`, {
        signal,
      });
      if (!response.ok) throw new Error("Swap activity unavailable");
      return { activity: await response.json(), end };
    },
  });
}
