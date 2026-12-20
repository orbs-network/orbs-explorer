import { getSpotPartnerIdentity } from "@orbs/domain/twap/partner-catalog";
import type { SpotConfig } from "@orbs/domain/twap/types";
import { getChainName } from "@orbs/domain/utils/utils";
import { Copy } from "@orbs/ui/controls/copy";
import { isAddress } from "viem";
import { EventListSkeleton } from "@/components/loading-skeletons";
import { Panel } from "@/components/operations/primitives";

type AddressRow = { label: string; value: string };

function addressFields(fields: object): AddressRow[] {
  return Object.entries(fields).flatMap(([label, value]) =>
    typeof value === "string" && isAddress(value, { strict: false })
      ? [{ label, value }]
      : [],
  );
}

function configGroups(config: SpotConfig, partnerId: string) {
  const defaults = config["*"];
  const groups = [];
  const matches = (key: string) =>
    getSpotPartnerIdentity(key, config).partnerId === partnerId;

  for (const [id, chain] of Object.entries(config)) {
    const entries = Object.entries(chain.dex ?? {}).filter(([key]) =>
      matches(key),
    );
    const historical = (chain.partnerAdapters ?? []).filter((entry) =>
      matches(entry.partnerId),
    );
    if (!entries.length && !historical.length) continue;
    const rows = [];
    for (const [key, dex] of entries) {
      const defaultDex = defaults?.dex?.[key];
      if (
        id !== "*" &&
        defaultDex &&
        Object.keys(defaultDex).length === Object.keys(dex).length &&
        Object.entries(dex).every(([field, value]) =>
          Object.entries(defaultDex).some(
            ([name, shared]) => name === field && shared === value,
          ),
        ) &&
        !(dex.solver && chain.adapter?.[dex.solver])
      )
        continue;
      for (const row of addressFields(dex)) {
        rows.push({
          ...row,
          label: entries.length > 1 ? key + " · " + row.label : row.label,
        });
      }
      const solver = dex.solver;
      const solverAddress =
        solver && (chain.adapter?.[solver] ?? defaults?.adapter?.[solver]);
      if (solverAddress)
        rows.push(
          ...addressFields({ [solver + " solver adapter"]: solverAddress }),
        );
    }
    rows.push(
      ...historical.map((entry) => ({
        label: "Historical adapter",
        value: entry.adapter,
      })),
    );
    if (id !== "*") rows.push(...addressFields(chain));
    if (rows.length)
      groups.push({
        label:
          id === "*"
            ? "Default deployment"
            : (getChainName(Number(id)) ?? "Chain " + id),
        rows,
      });
  }
  const shared = addressFields(defaults ?? {});
  if (shared.length && groups.length)
    groups.push({ label: "Shared protocol", rows: shared });
  return groups;
}

export function PartnerConfigAddresses({
  partnerId,
  config,
  loading,
}: {
  partnerId: string;
  config: SpotConfig | null;
  loading: boolean;
}) {
  const groups = config ? configGroups(config, partnerId) : [];
  return (
    <Panel title="Configuration addresses">
      {loading && !config ? (
        <EventListSkeleton label="Loading configuration addresses" />
      ) : groups.length ? (
        <div className="grid gap-x-8 gap-y-5 xl:grid-cols-2">
          {groups.map((group) => (
            <section key={group.label} className="min-w-0">
              <h3 className="mb-1 text-sm font-semibold">{group.label}</h3>
              <dl className="divide-y divide-border/60">
                {group.rows.map((row) => (
                  <div
                    key={row.label + row.value}
                    className="flex flex-wrap items-center justify-between gap-x-3 py-1.5"
                  >
                    <dt className="text-xs text-muted-foreground">
                      {row.label}
                    </dt>
                    <dd className="min-w-0 max-w-full">
                      <Copy text={row.value} value={row.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No configuration addresses available for this partner.
        </p>
      )}
    </Panel>
  );
}
