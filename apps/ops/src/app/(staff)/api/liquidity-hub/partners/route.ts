import { getSwaps } from "@orbs/domain/liquidity-hub/elastic-queries/get-swap";
import { isOrderPeriod } from "@/lib/order-period";
import { LIQUIDITY_HUB_ELASTIC_SERVER_URL } from "@orbs/domain/consts";
import { getSpotPartnerIdentity } from "@orbs/domain/twap/partner-catalog";

import type { SwapActivity } from "@/hooks/use-liquidity-hub-partners";
const prices = {
  priced: {
    filter: { range: { amountInUSD: { gte: 0 } } },
    aggs: { usd: { sum: { field: "amountInUSD" } } },
  },
};
type Amount = {
  doc_count: number;
  priced: { doc_count: number; usd: { value: number } };
};
const amount = (entry: Amount) => ({
  priced: entry.priced.doc_count,
  usd: entry.priced.usd.value,
});
type Current = Amount & {
  latest: { value: number | null };
  pending: Amount;
  successful: Amount;
  failed: Amount & {
    reasons: {
      sum_other_doc_count: number;
      buckets: { key: string; doc_count: number }[];
    };
  };
};
type Key = { dex: string; chain: number };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const period = params.get("period");
  const end = Number(params.get("end"));
  if (
    period !== null &&
    (!isOrderPeriod(period) ||
      !Number.isSafeInteger(end) ||
      end <= 0 ||
      end > 8640000000000000)
  )
    return Response.json(
      { error: "Invalid swap activity scope" },
      { status: 400 },
    );
  const duration = period && period !== "all" ? Number(period) * 86400000 : 0;
  const query = period
    ? getSwaps({
        page: 0,
        limit: 0,
        startDate: duration ? end - 2 * duration : undefined,
        endDate: end,
      }).query
    : { term: { "type.keyword": "swap" } };
  const activity: SwapActivity[] = [];
  const partners = new Map<string, Set<number>>();
  let after: Key | undefined;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);
  try {
    do {
      const response = await fetch(
        `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search?allow_no_indices=false`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            size: 0,
            query,
            aggs: {
              partners: {
                ...(period && {
                  aggs: {
                    ...(duration && {
                      previous: {
                        filter: {
                          range: { timestamp: { lt: end - duration } },
                        },
                        aggs: prices,
                      },
                    }),
                    current: {
                      filter: duration
                        ? { range: { timestamp: { gte: end - duration } } }
                        : { match_all: {} },
                      aggs: {
                        ...prices,
                        latest: { max: { field: "timestamp" } },
                        pending: {
                          filter: { term: { "swapStatus.keyword": "during" } },
                          aggs: prices,
                        },
                        successful: {
                          filter: {
                            terms: {
                              "swapStatus.keyword": ["success", "succeeded"],
                            },
                          },
                          aggs: prices,
                        },
                        failed: {
                          filter: { term: { "swapStatus.keyword": "failed" } },
                          aggs: {
                            ...prices,
                            reasons: {
                              terms: { field: "error.keyword", size: 20 },
                            },
                          },
                        },
                      },
                    },
                  },
                }),
                composite: {
                  size: 500,
                  after,
                  sources: [
                    { dex: { terms: { field: "dex.keyword" } } },
                    { chain: { terms: { field: "chainId" } } },
                  ],
                },
              },
            },
          }),
          next: { revalidate: 300 },
          signal,
        },
      );
      if (!response.ok) throw new Error();
      const data = await response.json();
      const page = data.aggregations?.partners;
      if (
        !data._shards?.total ||
        data._shards.failed ||
        data.timed_out ||
        !Array.isArray(page?.buckets)
      )
        throw new Error();
      for (const { key, current, previous } of page.buckets as {
        key: Key;
        current: Current;
        previous?: Amount;
      }[]) {
        const dex = key.dex.trim().toLowerCase();
        if (!dex || (!period && dex === "external") || dex === "playground")
          continue;
        const id = getSpotPartnerIdentity(dex).partnerId;
        if (period) {
          const { pending, successful, failed, latest } = current;
          activity.push({
            partnerId: id,
            chainId: Number(key.chain),
            count: current.doc_count,
            pending: pending.doc_count,
            successful: successful.doc_count,
            failed: failed.doc_count,
            last: latest.value ?? 0,
            ...amount(current),
            previous: previous
              ? { count: previous.doc_count, ...amount(previous) }
              : undefined,
            values: {
              pending: amount(pending),
              successful: amount(successful),
              failed: amount(failed),
            },
            failures: failed.reasons.sum_other_doc_count
              ? undefined
              : failed.reasons.buckets.map((bucket) => ({
                  reason: bucket.key,
                  count: bucket.doc_count,
                })),
          });
          continue;
        }
        const chains = partners.get(id) ?? new Set<number>();
        chains.add(Number(key.chain));
        partners.set(id, chains);
      }
      after = page.after_key;
    } while (after);
    if (period) return Response.json(activity);
    return Response.json(
      Object.fromEntries(
        [...partners].map(([id, chains]) => [
          id,
          [...chains].sort((a, b) => a - b),
        ]),
      ),
    );
  } catch {
    return Response.json(
      { error: "Liquidity Hub server logs unavailable" },
      { status: 503 },
    );
  }
}
