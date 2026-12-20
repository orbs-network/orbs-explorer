import { deployments, deploymentPartner } from "@/lib/twap-products";
import { getLegacyActivity } from "@/lib/legacy-twap-activity";
import { isOrderPeriod } from "@/lib/order-period";

export const maxDuration = 240;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const period = params.get("period") ?? "7";
  const chains = params.getAll("chain_id");
  const orderId = params.get("order_id");
  const contract = params.get("contract")?.toLowerCase();
  if (
    orderId !== null &&
    (!/^\d+$/.test(orderId) || chains.length !== 1 || !contract)
  )
    return Response.json({ error: "Invalid TWAP order" }, { status: 400 });
  const configs = deployments.filter(
    (config) =>
      (!orderId || config.twapAddress.toLowerCase() === contract) &&
      deploymentPartner(config) === params.get("partner") &&
      (!chains.length || chains.includes(String(config.chainId))),
  );
  if (!configs.length || !isOrderPeriod(period))
    return Response.json({ error: "Invalid TWAP scope" }, { status: 400 });
  try {
    const activity = await getLegacyActivity(
      configs,
      Math.floor(Date.now() / 1000),
      period === "all" ? undefined : Number(period),
      AbortSignal.any([
        request.signal,
        AbortSignal.timeout(period === "all" ? 230_000 : 30_000),
      ]),
      params.get("details") === "1",
      orderId ?? undefined,
    );
    return Response.json(activity);
  } catch {
    return Response.json(
      { error: "TWAP subgraph unavailable" },
      { status: 503 },
    );
  }
}
