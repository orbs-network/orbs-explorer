import { countSessions, type SessionSteps } from "./portal-funnel";
import { ELASTIC_ENDPOINT } from "@orbs/domain/consts";
import { pageSize, type PortalFilters } from "./portal-filters";
const exact = (field: string, value: string) => ({
  term: { [field + ".keyword"]: value },
});
const event = (value: string) => exact("event", value);
const count = (value: string) => ({ filter: event(value) });
const terms = (field: string) => ({
  terms: { field: field + ".keyword", size: 8 },
});
const any = (...should: object[]) => ({
  bool: { should, minimum_should_match: 1 },
});

const paymentActions = ["spot-fee-transfer", "trading-deposit"];
const paymentEvents = (ending: string) => ({
  terms: {
    "event.keyword": paymentActions.map((action) => action + "-" + ending),
  },
});
const reportedFailure = any(
  exact("eventOutcome", "failed"),
  event("submission-failed"),
  paymentEvents("failed"),
);
const rejectionSignal = any(
  exact("reason", "cancelled"),
  exact("errorType", "UserRejectedRequestError"),
  { term: { errorCode: 4001 } },
);
const rejected = { bool: { filter: [reportedFailure, rejectionSignal] } };
const failed = {
  bool: { filter: [reportedFailure], must_not: [rejectionSignal] },
};
function paymentOutcome(events: object, outcome: string) {
  if (outcome === "rejected" || outcome === "failed")
    return {
      bool: { filter: [events, outcome === "rejected" ? rejected : failed] },
    };
  return events;
}
const fields =
  "timestampIso event eventAction eventCategory eventOutcome eventId operationId sessionId storyStep sessionElapsedMs durationMs product page step stage siteOrigin navigationType appName partnerId walletAddress walletChainId walletConnector feesWallet revenueWallet chainId amountUsdc paymentState transactionHash approvalHash blockNumber gasUsed reason errorType errorCode httpMethod httpStatus notificationDelivered integrationMode launchPath policyAccepted policyVersion dexUrl appUrl extraTradingFeePercent builderFeeTenthsBps".split(
    " ",
  );
export interface Count {
  doc_count: number;
}
export interface Bucket extends Count {
  key: string;
}
interface Ranking {
  buckets: Bucket[];
}
export interface Daily extends Count {
  key: number;
  visits: Count;
  attempts: Count;
  successes: Count;
  submissionFailures: Count;
  paymentRequests: Count;
  paymentSuccess: Count;
  paymentFailures: Count;
  paymentRejections: Count;
}
export type PortalEvent = Record<string, string | number | boolean | undefined>;
interface Aggregations {
  visits: Count;
  attempts: Count;
  successes: Count;
  wallets: { value: number };
  failures: Count & { events: Ranking; reasons: Ranking };
  daily: { buckets: Daily[] };
  payments: { buckets: Record<string, Count> };
}
async function search<T>(
  signal: AbortSignal | undefined,
  body: object,
): Promise<T> {
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch(
    ELASTIC_ENDPOINT + "/orbs-partner-portal.*/_search",
    {
      method: "POST",
      cache: "no-store",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timeout: "10s", ...body }),
    },
  );
  if (!response.ok) throw Error("Portal search failed");
  const result = await response.json();
  if (
    result.timed_out !== false ||
    result._shards?.failed !== 0 ||
    !result.aggregations
  )
    throw Error("Incomplete portal search");
  return result;
}
type PaymentTotal = { transactions: number; usdc: number; withAmount: number };
async function confirmedPayments(filter: object[], signal?: AbortSignal) {
  const totals: Record<string, PaymentTotal> = {
    spot: { transactions: 0, usdc: 0, withAmount: 0 },
    perps: { transactions: 0, usdc: 0, withAmount: 0 },
  };
  // A restored payment and repeated status polls can describe the same transfer.
  let after: Record<string, unknown> | undefined;
  do {
    const result: {
      aggregations: {
        transactions: {
          after_key?: Record<string, unknown>;
          buckets: {
            key: { product: string };
            amount: { buckets: { key: string | number }[] };
          }[];
        };
      };
    } = await search(signal, {
      size: 0,
      query: {
        bool: {
          filter: [
            ...filter,
            exact("paymentState", "confirmed"),
            any(
              event("deposit-status"),
              event("trading-deposit-success"),
              event("spot-fee-transfer-success"),
            ),
          ],
        },
      },
      aggs: {
        transactions: {
          composite: {
            size: 500,
            after,
            sources: [
              { product: { terms: { field: "product.keyword" } } },
              { chain: { terms: { field: "chainId" } } },
              { hash: { terms: { field: "transactionHash.keyword" } } },
            ],
          },
          aggs: { amount: { terms: { field: "amountUsdc.keyword", size: 1 } } },
        },
      },
    });
    const batch = result.aggregations.transactions;
    for (const row of batch.buckets) {
      const total = totals[row.key.product];
      if (!total) continue;
      total.transactions++;
      const amount = Number(row.amount.buckets[0]?.key);
      if (Number.isFinite(amount) && amount > 0) {
        total.usdc += amount;
        total.withAmount++;
      }
    }
    after = batch.buckets.length === 500 ? batch.after_key : undefined;
  } while (after);
  return totals;
}
async function sessionFunnel(filter: object[], signal?: AbortSignal) {
  const totals = { visits: 0, attempts: 0, successes: 0 };
  let after: Record<string, string> | undefined;
  const step = (name: string, metric: "min" | "max") => ({
    filter: event(name),
    aggs: { step: { [metric]: { field: "storyStep" } } },
  });
  do {
    const result: {
      aggregations: {
        sessions: {
          after_key?: Record<string, string>;
          buckets: SessionSteps[];
        };
      };
    } = await search(signal, {
      size: 0,
      query: {
        bool: {
          filter: [
            ...filter,
            any(
              event("app-visit"),
              event("deposit-step-submit-request"),
              event("submission-success"),
            ),
          ],
        },
      },
      aggs: {
        sessions: {
          composite: {
            size: 1000,
            after,
            sources: [{ session: { terms: { field: "sessionId.keyword" } } }],
          },
          aggs: {
            visit: step("app-visit", "min"),
            attempt: step("deposit-step-submit-request", "min"),
            success: step("submission-success", "max"),
          },
        },
      },
    });
    const batch = result.aggregations.sessions;
    const counts = countSessions(batch.buckets);
    totals.visits += counts.visits;
    totals.attempts += counts.attempts;
    totals.successes += counts.successes;
    after = batch.buckets.length === 1000 ? batch.after_key : undefined;
  } while (after);
  return totals;
}
export async function getPortalAnalytics(
  filters: PortalFilters,
  signal?: AbortSignal,
) {
  const end = Date.now(),
    today = new Date(end).setUTCHours(0, 0, 0, 0),
    start = today - (Number(filters.days) - 1) * 86400000;
  const filter: object[] = [
    { range: { timestampIso: { gte: start, lte: end } } },
  ];
  if (filters.product !== "all") filter.push(exact("product", filters.product));
  if (filters.category !== "all")
    filter.push(exact("eventCategory", filters.category));
  if (filters.outcome !== "all")
    filter.push(
      filters.outcome === "failed"
        ? failed
        : filters.outcome === "rejected"
          ? rejected
          : filters.outcome === "success"
            ? any(exact("eventOutcome", "success"), event("submission-success"))
            : filters.outcome === "request"
              ? any(
                  exact("eventOutcome", "request"),
                  event("deposit-step-submit-request"),
                )
              : exact("eventOutcome", filters.outcome),
    );
  if (filters.event) filter.push(event(filters.event));
  if (filters.search)
    filter.push(
      any(
        ...[
          "walletAddress",
          "sessionId",
          "partnerId",
          "appName",
          "operationId",
          "transactionHash",
          "event",
        ].map((field) => ({
          prefix: {
            [field + ".keyword"]: {
              value: filters.search,
              case_insensitive: true,
            },
          },
        })),
      ),
    );
  const activity = {
    visits: count("app-visit"),
    attempts: count("deposit-step-submit-request"),
    successes: count("submission-success"),
  };
  const [data, confirmed, funnel] = await Promise.all([
    search<{
      hits: {
        total: { value: number };
        hits: {
          _id: string;
          _source: PortalEvent;
          matched_queries?: string[];
        }[];
      };
      aggregations: Aggregations;
    }>(signal, {
      size: pageSize,
      from: (filters.page - 1) * pageSize,
      _source: fields,
      sort: [
        { timestampIso: "desc" },
        { "eventId.keyword": { order: "desc", unmapped_type: "keyword" } },
      ],
      track_total_hits: true,
      query: {
        bool: {
          filter,
          should: [{ bool: { ...rejected.bool, _name: "rejected" } }],
          minimum_should_match: 0,
        },
      },
      aggs: {
        ...activity,
        wallets: { cardinality: { field: "walletAddress.keyword" } },
        daily: {
          date_histogram: {
            field: "timestampIso",
            calendar_interval: "day",
            min_doc_count: 0,
            extended_bounds: { min: start, max: today },
          },
          aggs: {
            ...activity,
            submissionFailures: {
              filter: {
                bool: {
                  filter: [event("submission-failed")],
                  must_not: [rejectionSignal],
                },
              },
            },
            paymentRequests: { filter: paymentEvents("request") },
            paymentSuccess: { filter: paymentEvents("success") },
            paymentFailures: {
              filter: paymentOutcome(paymentEvents("failed"), "failed"),
            },
            paymentRejections: {
              filter: paymentOutcome(paymentEvents("failed"), "rejected"),
            },
          },
        },
        failures: {
          filter: failed,
          aggs: { events: terms("event"), reasons: terms("reason") },
        },
        payments: {
          filters: {
            filters: Object.fromEntries(
              paymentActions.flatMap((action) =>
                ["request", "success", "failed", "rejected"].map((outcome) => [
                  action + "-" + outcome,
                  paymentOutcome(
                    event(
                      action +
                        "-" +
                        (outcome === "rejected" ? "failed" : outcome),
                    ),
                    outcome,
                  ),
                ]),
              ),
            ),
          },
        },
      },
    }),
    confirmedPayments(filter, signal),
    filter.length === 1
      ? sessionFunnel(filter, signal).catch(() => null)
      : undefined,
  ]);
  return {
    ...data.aggregations,
    confirmed,
    funnel,
    end,
    total: data.hits.total.value,
    events: data.hits.hits,
  };
}
export type PortalAnalytics = Awaited<ReturnType<typeof getPortalAnalytics>>;
