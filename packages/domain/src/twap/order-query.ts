import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { REACT_QUERY_KEYS } from "../consts";
import { preloadTokenMetadata } from "../token-metadata";
import { getSpotOrder } from "./api";
import { getTwapTokenReferences } from "./token-metadata";

/** Detail pages and previews share data, while services and environments stay isolated. */
export function spotOrderQueryOptions(
  {
    hash,
    source,
    sinkApiUrl,
  }: { hash?: string; source?: string; sinkApiUrl?: string },
  queryClient: QueryClient,
) {
  return queryOptions({
    queryKey: [REACT_QUERY_KEYS.spotOrder, hash, sinkApiUrl, source],
    queryFn: async ({ signal }) => {
      const order = await getSpotOrder({
        hash: hash!,
        source,
        sinkApiUrl,
        signal,
      });
      if (order)
        await preloadTokenMetadata(
          queryClient,
          getTwapTokenReferences([order]),
          signal,
        );
      return order ?? null;
    },
    enabled: /^0x[a-fA-F0-9]{64}$/.test(hash ?? ""),
    staleTime: 60_000,
    retry: 1,
  });
}
