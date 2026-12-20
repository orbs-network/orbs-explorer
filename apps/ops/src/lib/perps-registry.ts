import type { PlatformSnapshot, SnapshotHistory } from "./perps-snapshots";

type Deployment = {
  partnerId: string;
  chainId: string;
  status: "enabled" | "disabled";
};

export type PerpsEntry =
  | PlatformSnapshot
  | (Pick<Deployment, "partnerId" | "chainId"> & {
      partnerChainKey: string;
      timestamp: null;
      openPositionCount?: never;
      grossOpenInterestMicros?: never;
      totalEquityMicros?: never;
    });

function perpsOrigin() {
  return process.env.PERPS_REGISTRY_ORIGIN || "https://perps-api.orbs.network";
}

export async function loadPerpsRegistry(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(6000);
  const response = await fetch(
    new URL("/api/v1/partner-registry", perpsOrigin()),
    {
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    },
  );
  if (!response.ok)
    throw new Error("Perps registry returned " + response.status);
  const registry = await response.json();
  if (registry?.schemaVersion !== 1 || !Array.isArray(registry.lanes))
    throw new Error("Unsupported Perps registry");
  const deployments = new Map<string, Deployment>();
  for (const lane of registry.lanes) {
    const { partnerId, chainId, status } = lane ?? {};
    const key = partnerId + ":" + chainId;
    if (
      typeof partnerId !== "string" ||
      !partnerId.trim() ||
      partnerId.includes(":") ||
      typeof chainId !== "string" ||
      !/^[1-9]\d*$/.test(chainId) ||
      (status !== "enabled" && status !== "disabled") ||
      deployments.has(key)
    )
      throw new Error("Invalid or duplicate Perps deployment");
    deployments.set(key, { partnerId, chainId, status });
  }
  return deployments;
}

export function matchPerpsReports(
  registry: Map<string, Deployment>,
  data: SnapshotHistory,
) {
  const reports = new Map(
    data.snapshots.map((row) => [row.partnerChainKey, row]),
  );
  const lastSeen = new Map(data.absent.map((row) => [row.key, row.last]));
  const snapshots: PlatformSnapshot[] = [];
  const missing: { key: string; last?: number }[] = [];
  const entries: PerpsEntry[] = [];
  const history: SnapshotHistory["history"] = {};
  for (const [key, { partnerId, chainId, status }] of registry) {
    if (status !== "enabled") continue;
    const report = reports.get(key);
    if (report) {
      const row = { ...report, partnerId, chainId };
      snapshots.push(row);
      entries.push(row);
      history[key] = data.history[key];
    } else {
      missing.push({ key, last: lastSeen.get(key) });
      entries.push({
        partnerId,
        chainId,
        partnerChainKey: key,
        timestamp: null,
      });
    }
  }
  snapshots.sort(
    (a, b) =>
      (b.grossOpenInterestMicros ?? -1) - (a.grossOpenInterestMicros ?? -1),
  );
  const excluded = data.snapshots
    .filter((row) => registry.get(row.partnerChainKey)?.status !== "enabled")
    .map((row) => ({
      key: row.partnerChainKey,
      reason: registry.has(row.partnerChainKey)
        ? "Disabled"
        : "Not in registry",
      exposure: row.grossOpenInterestMicros,
    }));
  return { snapshots, entries, history, missing, excluded };
}

// The risk config includes the entire market list. Cache each partner-chain
// response separately and only send its tier 0 rate to the dashboard.
export async function loadPerpsFees(
  entries: PerpsEntry[],
  signal?: AbortSignal,
) {
  const url = new URL("/api/v1/risk-config", perpsOrigin());
  const timeout = AbortSignal.timeout(10000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const fees: Record<string, number | null> = {};
  const pending = entries.map((entry) => entry.partnerChainKey);
  async function worker() {
    while (pending.length) {
      const key = pending.shift()!;
      fees[key] = null;
      if (requestSignal.aborted) continue;
      try {
        const response = await fetch(url, {
          headers: { "X-Partner-Chain-Key": key },
          next: { revalidate: 300 },
          signal: requestSignal,
        });
        if (!response.ok) continue;
        const { feeTiers } = await response.json();
        if (!Array.isArray(feeTiers)) continue;
        const base = feeTiers.find(
          (tier) => tier?.tierLevel === 0,
        )?.totalFeeRateBps;
        if (Number.isSafeInteger(base) && base >= 0) fees[key] = base;
      } catch {
        // A missing rate must never suppress exposure or other networks' fees.
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(5, entries.length) }, worker),
  );
  signal?.throwIfAborted();
  return fees;
}
