import { partnerOverride } from "@orbs/domain/partners";
import { getChainName } from "@orbs/domain/utils/utils";
import type { PerpsEntry } from "./perps-registry";

// Perps frontend origins from perpetual-hub/partner-config/src/partners.ts.
// The live registry supplies deployment membership only. Carbon's configured
// origin returned 404, so it has no link until a working site is confirmed.
const perpsSites = new Map<string, { url: string; label?: string }>([
  ["atlantis", { url: "https://perps.atlantisdex.xyz" }],
  ["global", { url: "https://perps-dev.orbs.network", label: "Dev" }],
  ["gryps", { url: "https://app.gryps.finance" }],
  ["orvex", { url: "https://perps-orvex-v2.vercel.app", label: "Provisional" }],
  ["quickswap", { url: "https://www.qperps.exchange" }],
  ["thena", { url: "https://perps.thena.fi" }],
  ["treble", { url: "https://perps.trebleswap.com" }],
]);

export function perpsPartnerRows(
  snapshots: PerpsEntry[],
  search: string,
  split: boolean,
  hideEmpty: boolean,
) {
  const query = search.trim().toLowerCase();
  const groups = new Map<string, PerpsEntry[]>();
  for (const snapshot of snapshots) {
    const key = split
      ? snapshot.partnerChainKey
      : (snapshot.partnerId ?? snapshot.partnerChainKey);
    const group = groups.get(key) ?? [];
    group.push(snapshot);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, group]) => {
    const id = group[0].partnerId ?? group[0].partnerChainKey;
    const partner = partnerOverride(id)?.name ?? id;
    const reports = group.filter((row) => row.timestamp !== null);
    const networks = group
      .map(({ chainId, partnerChainKey, timestamp }) => ({
        missing: timestamp === null,
        id: chainId,
        key: partnerChainKey,
        name: getChainName(Number(chainId)) || chainId || "—",
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "en"));
    const sum = (
      field:
        | "openPositionCount"
        | "grossOpenInterestMicros"
        | "totalEquityMicros",
    ) =>
      reports.length && reports.every((row) => typeof row[field] === "number")
        ? reports.reduce((total, row) => total + row[field]!, 0)
        : undefined;
    return {
      key,
      id,
      partner,
      site: perpsSites.get(id.toLowerCase()),
      networks,
      chain: networks.map((n) => n.name).join(", "),
      openPositionCount: sum("openPositionCount"),
      grossOpenInterestMicros: sum("grossOpenInterestMicros"),
      totalEquityMicros: sum("totalEquityMicros"),
      reported: reports.length
        ? Math.min(...reports.map((row) => new Date(row.timestamp).getTime()))
        : undefined,
    };
  }).filter(
    (row) =>
      (!hideEmpty ||
        row.openPositionCount !== 0 ||
        row.networks.some((n) => n.missing)) &&
      [
        row.partner,
        row.id,
        row.site?.url,
        row.chain,
        ...row.networks.flatMap((n) => [n.key, n.id]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
}
