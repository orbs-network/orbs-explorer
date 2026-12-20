import { AnalyticsSkeleton } from "@/components/loading-skeletons";
import { PerpsPartners, PerpsHeader } from "@/components/perps/partners";
import { money } from "@/components/perps/format";
import { partnerOverride } from "@orbs/domain/partners";
import { ExposureHistory } from "@/components/perps/exposure-history";
import { getChainName } from "@orbs/domain/utils/utils";
import { cacheSignal, Suspense } from "react";
import { MiniappShell } from "@/components/miniapp-shell";
import { Page } from "@/components/page";
import { loadPerpsSnapshots } from "@/lib/perps-snapshots";

import {
  loadPerpsFees,
  type PerpsEntry,
  loadPerpsRegistry,
  matchPerpsReports,
} from "@/lib/perps-registry";

async function PartnersWithFees({
  entries,
  end,
}: {
  entries: PerpsEntry[];
  end: number;
}) {
  const fees = await loadPerpsFees(entries, cacheSignal() ?? undefined);
  return <PerpsPartners snapshot={end} snapshots={entries} fees={fees} />;
}

async function Snapshots() {
  const signal = cacheSignal() ?? undefined;
  const [registry, reports] = await Promise.allSettled([
    loadPerpsRegistry(signal),
    loadPerpsSnapshots(signal),
  ]);
  if (registry.status === "rejected" || reports.status === "rejected") {
    const failed =
      registry.status === "rejected" ? "partner registry" : "snapshot service";
    return (
      <div className="space-y-4">
        <PerpsHeader />
        <p role="alert" className="rounded-xl bg-destructive/10 p-5">
          The Perps {failed} is unavailable. Refresh to retry.
        </p>
        {registry.status === "rejected" && reports.status === "fulfilled" && (
          <details className="text-sm">
            <summary className="cursor-pointer">
              Unverified reports · {reports.value.snapshots.length} pairs
            </summary>
            <p>
              These reports may include test networks. Production totals are
              unavailable.
            </p>
            <ul>
              {reports.value.snapshots.map((row) => (
                <li key={row.partnerChainKey}>
                  {row.partnerChainKey} · {money(row.grossOpenInterestMicros)}{" "}
                  open interest
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    );
  }
  const { hours, truncated, end } = reports.value;
  const { snapshots, entries, history } = matchPerpsReports(
    registry.value,
    reports.value,
  );
  const pairName = (key: string) => {
    const [partner, chain] = key.split(":");
    const name = partnerOverride(partner)?.name ?? partner;
    return chain ? name + " · " + (getChainName(Number(chain)) || chain) : key;
  };
  const partners = entries.length ? (
    <Suspense fallback={<PerpsPartners snapshot={end} snapshots={entries} />}>
      <PartnersWithFees entries={entries} end={end} />
    </Suspense>
  ) : null;
  if (!snapshots.length)
    return (
      <div className="space-y-4">
        <PerpsHeader updatedAt={end} />
        {partners ?? <p>No enabled partner networks.</p>}
      </div>
    );
  const total = (
    field:
      | "openPositionCount"
      | "grossOpenInterestMicros"
      | "totalEquityMicros",
  ) =>
    snapshots.every((row) => typeof row[field] === "number")
      ? snapshots.reduce((sum, row) => sum + (row[field] ?? 0), 0)
      : undefined;
  const partnerExposure = new Map<string, number | null>();
  for (const row of snapshots) {
    const partner = row.partnerId ?? row.partnerChainKey;
    const previous = partnerExposure.get(partner);
    partnerExposure.set(
      partner,
      previous === null || row.grossOpenInterestMicros == null
        ? null
        : (previous ?? 0) + row.grossOpenInterestMicros,
    );
  }
  const ranking = [...partnerExposure]
    .filter((entry): entry is [string, number] => entry[1] !== null)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const maximum = ranking[0]?.[1] || 1;
  return (
    <div className="space-y-6">
      <PerpsHeader updatedAt={end} />
      {truncated && (
        <p role="status" className="text-sm text-warning">
          Results may be incomplete.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Gross open interest", money(total("grossOpenInterestMicros"))],
          ["Total equity", money(total("totalEquityMicros"))],
          ["Open positions", total("openPositionCount") ?? "—"],
          ["Reporting pairs", snapshots.length],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-card px-4 py-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-words text-xl font-semibold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {partners}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ExposureHistory
          history={history}
          hours={hours}
          lanes={snapshots.map((row) => ({
            key: row.partnerChainKey,
            label: pairName(row.partnerChainKey),
          }))}
        />
        <section className="rounded-xl bg-card p-4">
          <h2 className="text-lg font-semibold">Open interest by partner</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Top five partners by reported exposure across chains
          </p>
          {ranking.length ? (
            <ol className="mt-6 space-y-3">
              {ranking.map(([name, value]) => (
                <li key={name}>
                  <div className="mb-1.5 flex justify-between gap-4 text-sm">
                    <span className="font-medium">
                      {partnerOverride(name)?.name ?? name}
                    </span>
                    <span className="tabular-nums">{money(value)}</span>
                  </div>
                  <div
                    aria-hidden
                    className="h-1.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full rounded-full bg-chart-2"
                      style={{ width: `${(value / maximum) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="my-8 text-sm">
              No partner has complete exposure data.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

export default function PerpsPage() {
  return (
    <MiniappShell app="perps">
      <Page>
        <Suspense
          fallback={<AnalyticsSkeleton label="Loading platform snapshots" />}
        >
          <Snapshots />
        </Suspense>
      </Page>
    </MiniappShell>
  );
}
