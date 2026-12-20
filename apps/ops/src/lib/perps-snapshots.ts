import { ELASTIC_ENDPOINT } from "@orbs/domain/consts";

export interface PlatformSnapshot {
  partnerChainKey: string;
  partnerId?: string;
  chainId?: string;
  timestamp: string;
  openPositionCount?: number;
  grossOpenInterestMicros?: number;
  totalEquityMicros?: number;
}

export interface SnapshotHistory {
  snapshots: PlatformSnapshot[];
  hours: number[];
  history: Record<string, (number | null)[]>;
  truncated: boolean;
  end: number;
  absent: { key: string; last: number }[];
}

interface LaneBucket {
  key: string;
  hours: {
    buckets: {
      key: number;
      latest: { hits: { hits: { _source: PlatformSnapshot }[] } };
    }[];
  };
}

const hourMs = 3_600_000;

export async function loadPerpsSnapshots(
  signal?: AbortSignal,
): Promise<SnapshotHistory> {
  const end = Date.now();
  const start = end - 24 * hourMs;
  const hours = Array.from(
    { length: 25 },
    (_, i) => Math.floor(start / hourMs) * hourMs + i * hourMs,
  );
  const timeout = AbortSignal.timeout(10000);
  const response = await fetch(`${ELASTIC_ENDPOINT}/orbs-perps2.*/_search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: JSON.stringify({
      size: 0,
      track_total_hits: false,
      query: {
        bool: {
          filter: [
            { term: { "eventType.keyword": "platform_summary" } },
            { term: { "status.keyword": "snapshot" } },
            { exists: { field: "partnerChainKey.keyword" } },
            { range: { timestamp: { gte: end - 7 * 24 * hourMs, lte: end } } },
          ],
        },
      },
      aggs: {
        recent: {
          terms: {
            field: "partnerChainKey.keyword",
            size: 500,
            order: { last: "desc" },
          },
          aggs: { last: { max: { field: "timestamp" } } },
        },
        current: {
          filter: { range: { timestamp: { gte: start } } },
          aggs: {
            lanes: {
              terms: {
                field: "partnerChainKey.keyword",
                size: 100,
                order: { last_report: "desc" },
              },
              aggs: {
                last_report: { max: { field: "timestamp" } },
                hours: {
                  date_histogram: {
                    field: "timestamp",
                    fixed_interval: "1h",
                    min_doc_count: 1,
                  },
                  aggs: {
                    latest: {
                      top_hits: {
                        size: 1,
                        sort: [{ timestamp: "desc" }],
                        _source: [
                          "partnerChainKey",
                          "partnerId",
                          "chainId",
                          "timestamp",
                          "openPositionCount",
                          "grossOpenInterestMicros",
                          "totalEquityMicros",
                        ],
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
  });
  if (!response.ok)
    throw new Error(`Perps snapshot query returned ${response.status}`);
  const result = await response.json();
  if (
    result.timed_out ||
    result._shards?.failed ||
    !Array.isArray(result.aggregations?.current?.lanes?.buckets) ||
    !Array.isArray(result.aggregations?.recent?.buckets)
  ) {
    throw new Error("Incomplete Perps snapshot response");
  }
  const {
    recent,
    current: { lanes },
  } = result.aggregations;
  const absent = (recent.buckets as { key: string; last: { value: number } }[])
    .filter((row) => row.last.value < start)
    .map((row) => ({ key: row.key, last: row.last.value }));
  const snapshots: PlatformSnapshot[] = [];
  const history: SnapshotHistory["history"] = Object.create(null);
  for (const lane of lanes.buckets as LaneBucket[]) {
    const buckets = lane.hours.buckets;
    const latest = buckets.at(-1)?.latest.hits.hits[0]?._source;
    if (!latest) throw new Error("Missing platform snapshot");
    snapshots.push(latest);
    const byHour = new Map(
      buckets.map((bucket) => [
        bucket.key,
        bucket.latest.hits.hits[0]?._source.grossOpenInterestMicros,
      ]),
    );
    history[lane.key] = hours.map((hour) => byHour.get(hour) ?? null);
  }
  snapshots.sort(
    (a, b) =>
      (b.grossOpenInterestMicros ?? -1) - (a.grossOpenInterestMicros ?? -1),
  );
  return {
    snapshots,
    hours,
    history: { ...history },
    end,
    absent,
    truncated: lanes.sum_other_doc_count > 0 || recent.sum_other_doc_count > 0,
  };
}
