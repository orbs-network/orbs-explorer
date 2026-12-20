import { useQueries } from "@tanstack/react-query";
import type { LegacyActivity } from "@/lib/legacy-twap-activity";
import type { ScopedPartnerIntegration } from "@/lib/partner-integrations";

export function useLegacyTwap(
  partners: ScopedPartnerIntegration[],
  period = "7",
) {
  const legacy = partners.filter((partner) => partner.twap.length);
  return useQueries({
    queries: legacy.map(({ id, twap }) => ({
      queryKey: ["legacy-twap", "orders", id, period, twap],
      staleTime: 60_000,
      refetchInterval: 300_000,
      retry: false,
      queryFn: async ({
        signal,
      }: {
        signal: AbortSignal;
      }): Promise<LegacyActivity> => {
        const query = new URLSearchParams({ partner: id, period });
        for (const chain of twap) query.append("chain_id", String(chain));
        const response = await fetch(`/api/legacy-twap?${query}`, { signal });
        if (!response.ok) throw new Error("TWAP subgraph unavailable");
        return response.json();
      },
    })),
    combine: (results) =>
      Object.fromEntries(
        results.map((result, index) => [
          legacy[index].id,
          result.data ??
            (result.isPending && !result.isFetched ? "loading" : "unavailable"),
        ]),
      ) as Record<string, LegacyActivity | "loading" | "unavailable">,
  });
}
