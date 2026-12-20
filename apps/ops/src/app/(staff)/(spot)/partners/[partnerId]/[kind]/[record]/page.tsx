import { notFound } from "next/navigation";
import { Page } from "@/components/page";
import { BackButton } from "@/components/back-button";
import { PartnerProductActivity } from "@/components/partners/partner-product-activity";
import { partnerSectionHref } from "@/lib/partner-navigation";
import { partnerOverride } from "@orbs/domain/partners";

export default async function ActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ partnerId: string; kind: string; record: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { partnerId, kind, record } = await params;
  const search = await searchParams;
  const { network, contract, timestamp } = search;
  const twap = kind === "twap";
  if (
    (!twap && kind !== "swap") ||
    typeof network !== "string" ||
    !/^\d+$/.test(network) ||
    (twap
      ? typeof contract !== "string" || !/^\d+$/.test(record)
      : !Number.isSafeInteger(Number(timestamp)))
  )
    notFound();
  const product = twap ? "twap" : "liquidityHub";
  const scope = new URLSearchParams();
  for (const key of ["period", "chain_id"])
    for (const value of [search[key]].flat())
      if (value) scope.append(key, value);
  const name = partnerOverride(partnerId)?.name ?? partnerId;
  return (
    <Page className="max-w-3xl space-y-4">
      <BackButton
        label={name + " activity"}
        fallbackHref={partnerSectionHref(partnerId, scope, product)}
      />
      <header>
        <p className="text-sm text-muted-foreground">{name}</p>
        <h1 className="text-xl font-semibold">
          {twap ? "TWAP order #" + record : "Liquidity Hub swap"}
        </h1>
      </header>
      <PartnerProductActivity
        partnerId={partnerId}
        product={product}
        overview={false}
        networks={[Number(network)]}
        detail={{
          id: record,
          network,
          contract: typeof contract === "string" ? contract : undefined,
          timestamp: twap ? undefined : Number(timestamp),
        }}
      />
    </Page>
  );
}
