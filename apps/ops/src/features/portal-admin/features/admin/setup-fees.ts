import { portalFetch } from "../../lib/telemetry/portal-fetch";
import { fetchSpotAnalytics } from "../spot-analytics/api";
import { fetchFeePage, summarizeFees } from "../spot-analytics/fill-fees";
import type { Setup } from "./setups";

export async function setupFees(
  row: Setup,
  signal: AbortSignal,
): Promise<number | null> {
  if (row.product === "perps") {
    const response = await portalFetch("/api/admin-requests", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "totals", id: row.id }),
    });
    if (!response.ok) throw new Error("Perps fees are unavailable.");
    const { fees } = await response.json();
    return Number.isFinite(fees) && fees >= 0 ? fees : null;
  }

  // The portal totals endpoint returns Spot referral payouts. Match the
  // execution fees in Spot Analytics using settled fills instead.
  const { orders } = await fetchSpotAnalytics(row.dexId, "all", signal);
  const eligible = orders.filter((order) => order.mayHaveFills);
  const pages: Awaited<ReturnType<typeof fetchFeePage>>[] = [];
  for (let offset = 0; offset < eligible.length; ) {
    const page = await fetchFeePage(
      eligible,
      offset,
      row.feeWallet.toLowerCase(),
      signal,
    );
    if (page.failed) return null;
    pages.push(page);
    offset = page.nextOffset;
  }
  const totals = summarizeFees(pages);
  return totals.priced === totals.fills ? totals.usd : null;
}
