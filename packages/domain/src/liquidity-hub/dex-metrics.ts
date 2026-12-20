import { canonicalPartnerId } from "../partners";

type Key = { dex: string; chain: number };
type Bucket = { key: Key; volume: { value: number }; fees: { value: number } };
type Page = {
  timed_out?: boolean;
  _shards?: { failed: number };
  aggregations: { partners: { buckets: Bucket[]; after_key?: Key } };
};

// Discover every partner/network pair in the same mined swaps used for the totals.
export async function loadDexMetrics(
  request: (query: unknown) => Promise<Page>,
  startDate?: number,
  endDate?: number,
) {
  const totals = new Map<
    string,
    { partnerId: string; chainId: number; volume: number; fees: number }
  >();
  let after: Key | undefined;
  do {
    const page = await request({
      size: 0,
      query: {
        bool: {
          filter: [
            { match: { type: "swap" } },
            { match_phrase: { txStatus: "Mined" } },
            ...(startDate && endDate
              ? [
                  {
                    range: {
                      timestamp: {
                        gte: new Date(startDate).toISOString(),
                        lte: new Date(endDate).toISOString(),
                      },
                    },
                  },
                ]
              : []),
          ],
          must_not: [
            {
              terms: {
                "user.keyword": [
                  "0xCbc71DF426b7f40779B9fca5eb1a8C92Ab546282",
                  "0xD607549CCC1B26a5992408DF73439C06e897A541",
                ],
              },
            },
          ],
        },
      },
      aggs: {
        partners: {
          composite: {
            size: 500,
            after,
            sources: [
              { dex: { terms: { field: "dex.keyword" } } },
              { chain: { terms: { field: "chainId" } } },
            ],
          },
          aggs: {
            volume: { sum: { field: "amountInUSD" } },
            fees: { sum: { field: "feeOutAmountUsd" } },
          },
        },
      },
    });
    if (page.timed_out || page._shards?.failed)
      throw new Error("Incomplete Liquidity Hub metrics");
    const { buckets, after_key } = page.aggregations.partners;
    for (const { key, volume, fees } of buckets) {
      const partnerId = canonicalPartnerId(key.dex.trim().toLowerCase());
      const chainId = Number(key.chain);
      if (!partnerId || !Number.isSafeInteger(chainId) || chainId <= 0)
        continue;
      const id = chainId + ":" + partnerId;
      const row = totals.get(id) ?? { partnerId, chainId, volume: 0, fees: 0 };
      row.volume += volume.value;
      row.fees += fees.value;
      totals.set(id, row);
    }
    after = buckets.length ? after_key : undefined;
  } while (after);
  return [...totals.values()];
}
