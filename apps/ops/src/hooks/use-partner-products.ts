import { useQuery } from "@tanstack/react-query";
import type { ProductReport } from "@/lib/twap-products";

export function usePartnerProducts(enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["legacy-twap", "products", "versions"],
    queryFn: async ({ signal }): Promise<ProductReport> => {
      const response = await fetch("/api/legacy-twap/products?versions=1", {
        signal,
      });
      if (!response.ok) throw new Error("Product logs unavailable");
      return response.json();
    },
    staleTime: 300_000,
    retry: 1,
  });
}
