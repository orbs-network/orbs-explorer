"use client";

import { PartnerVersionsSkeleton } from "@/components/loading-skeletons";
import { useQuery } from "@tanstack/react-query";
import type { SpotConfig } from "@orbs/domain/twap/types";
import { historyExchangeForPartners } from "@/lib/spot-history-scope";

type VersionReport = {
  versions: Record<string, string>;
  timestamp: string | number | null;
};

export function PartnerVersionsCard({
  partnerId,
  config,
  loading,
}: {
  partnerId: string;
  config: SpotConfig | null;
  loading: boolean;
}) {
  const adapters = historyExchangeForPartners(config, [partnerId]);
  const report = useQuery({
    queryKey: ["adapter-versions", adapters],
    enabled: !!adapters,
    staleTime: 300_000,
    retry: false,
    queryFn: async ({ signal }): Promise<VersionReport> => {
      const params = new URLSearchParams();
      for (const adapter of adapters?.split(",") ?? [])
        params.append("adapter", adapter);
      const response = await fetch(`/api/adapter-versions?${params}`, {
        signal,
      });
      if (!response.ok) throw new Error("UI logs unavailable");
      return response.json();
    },
  });
  return (
    <section
      aria-label="Reported versions"
      className="min-w-0 space-y-2 border-t border-border/70 bg-muted/20 px-4 py-4 text-xs sm:px-6 md:border-l md:border-t-0"
    >
      <h2 className="font-semibold text-foreground">Reported versions</h2>
      {report.isRefetchError && (
        <p role="status">Refresh failed. Showing previous versions.</p>
      )}
      {(!adapters && loading) || (adapters && report.isPending) ? (
        <PartnerVersionsSkeleton />
      ) : !adapters ? (
        <p className="text-muted-foreground">
          No adapter available for this partner.
        </p>
      ) : report.isLoadingError ? (
        <p className="text-muted-foreground">UI logs unavailable.</p>
      ) : report.data && Object.keys(report.data.versions).length ? (
        <>
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {Object.entries(report.data.versions)
              .filter(
                ([label]) => label !== "TWAP" || !report.data.versions.Spot,
              )
              .map(([label, version]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-mono text-sm font-medium text-foreground">
                    {version}
                  </dd>
                </div>
              ))}
          </dl>
          {report.data.timestamp != null && (
            <p className="text-muted-foreground">
              Reported {new Date(report.data.timestamp).toLocaleString()}
            </p>
          )}
        </>
      ) : (
        <p className="text-muted-foreground">
          No versions reported for this partner.
        </p>
      )}
    </section>
  );
}
