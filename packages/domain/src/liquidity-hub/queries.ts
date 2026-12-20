import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { LIQUIDITY_HUB_ELASTIC_SERVER_URL, TX_TRACE_SERVER } from "../consts";
import {
  LiquidityHubQuote,
  LiquidityHubSwap,
  SwapQueryResponse,
} from "../liquidity-hub/types";
import axios from "axios";
import { useQueryFilterParams } from "../hooks/use-query-filter-params";
import { fetchElastic } from "../api";
import { elasticQueries } from "./elastic-queries";
import { useMemo } from "react";
import { partnerOverride } from "../partners";
import { getLHPartners } from "./dashboard";
import { loadDexMetrics } from "./dex-metrics";
import _ from "lodash";
import { isHash } from "viem";
import { parseTimestampFromQuery } from "../utils/utils";
import { getLiquidityHubTx } from "./api";

function toFilterValues(value: unknown): string[] | undefined {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  const filtered = values.filter(
    (item): item is string => typeof item === "string" && item.length > 0,
  );

  return filtered.length ? filtered : undefined;
}

export function useLHPartners() {
  return useQuery({
    queryKey: ["liquidity-hub", "partners", "filter"],
    staleTime: 300_000,
    queryFn: async ({ signal }) => {
      const { data } = await axios.post(
        `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search`,
        {
          size: 0,
          query: { term: { "type.keyword": "swap" } },
          aggs: { partners: { terms: { field: "dex.keyword", size: 10000 } } },
        },
        { signal, timeout: 20_000 },
      );
      const partners = data.aggregations.partners;
      if (
        data.timed_out ||
        data._shards?.failed ||
        partners.sum_other_doc_count
      )
        throw new Error("Incomplete Liquidity Hub partner list");
      return getLHPartners(
        partners.buckets.map(({ key }: { key: string }) => key),
      );
    },
  });
}

export const useLHSwaps = () => {
  const {
    query: {
      chain_id,
      partner_id,
      min_dollar_value,
      in_token,
      out_token,
      fee_out_amount_usd,
      user,
      session_id,
      hash,
      timestamp,
      status,
    },
  } = useQueryFilterParams();

  return useInfiniteQuery({
    queryKey: [
      "useLiquidityHubSwaps",
      chain_id,
      user,
      partner_id,
      min_dollar_value,
      in_token,
      out_token,
      fee_out_amount_usd,
      session_id,
      hash,
      timestamp,
      status,
    ],
    queryFn: async ({ signal, pageParam }) => {
      const { from: startDate, to: endDate } =
        parseTimestampFromQuery(timestamp);
      const data = elasticQueries.getSwaps({
        startDate,
        endDate,
        page: pageParam,
        chainId: chain_id,
        limit: 100,
        walletAddress: toFilterValues(user),
        dex: partner_id?.flatMap(
          (id) => partnerOverride(id)?.identifiers ?? [id],
        ),
        minDollarValue: min_dollar_value,
        inToken: in_token,
        outToken: out_token,
        feeOutAmountUsd: fee_out_amount_usd,
        sessionId: session_id,
        txHash: hash ? [hash] : undefined,
        status: status as "success" | "failed",
      });

      const swaps = await fetchElastic<LiquidityHubSwap>(
        LIQUIDITY_HUB_ELASTIC_SERVER_URL,
        data,
        signal,
      );

      return swaps;
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      return lastPage.length >= 100 ? pages.length : undefined; // Return next page number or undefined if no more pages
    },
    getPreviousPageParam: (firstPage) => {
      return firstPage ? undefined : 0; // Modify based on how you paginate backwards
    },
    refetchInterval: 10000,
  });
};

export const useLHSwap = (identifier?: string) => {
  return useQuery<SwapQueryResponse | undefined>({
    queryKey: ["useLiquidityHubSession", identifier],
    queryFn: async ({ signal }) => {
      if (!identifier) {
        throw new Error("Invalid transaction hash or session id");
      }
      return getLiquidityHubTx(identifier, signal);
    },
    enabled: !!identifier,
  });
};

export const useLHLogTrace = (swap?: LiquidityHubSwap) => {
  return useQuery({
    queryKey: ["useLogTrace", swap?.sessionId],
    queryFn: async ({ signal }) => {
      if (!swap) {
        throw new Error("Swap is required");
      }
      const result = swap.txHash
        ? await axios.post(
            TX_TRACE_SERVER + "/run",
            {
              chainId: swap.chainId,
              txHash: swap.txHash,
            },
            {
              signal,
            },
          )
        : await axios.post(
            TX_TRACE_SERVER + "/call",
            {
              chainId: swap.chainId,
              blockNumber: swap.blockNumber,
              txData: swap.dexRouteData,
            },
            {
              signal,
            },
          );
      return result.data;
    },
    enabled: !!swap && swap.swapStatus === "success",
  });
};

export const useLHTotalSwapsVolume = () => {
  const {
    query: { timestamp },
  } = useQueryFilterParams();

  const { from: startDate, to: endDate } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );

  return useQuery({
    queryKey: ["useLHTotalSwapsVolume", timestamp],
    queryFn: async ({ signal }) => {
      const data = elasticQueries.getTotalSwapsVolume(startDate, endDate);
      const response = await axios.post(
        `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search`,
        { ...data },
        { signal },
      );

      return response.data.aggregations["0"].value;
    },
  });
};

export const useLHTotalFees = () => {
  const {
    query: { timestamp },
  } = useQueryFilterParams();

  const { from: startDate, to: endDate } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );

  return useQuery({
    queryKey: ["useLHTotalFees", timestamp],
    queryFn: async ({ signal }) => {
      const data = elasticQueries.getTotalFees(startDate, endDate);
      const response = await axios.post(
        `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search`,
        { ...data },
        { signal },
      );
      return response.data.aggregations["0"].value;
    },
  });
};

export const useLHTotalSwaps = () => {
  const {
    query: { timestamp },
  } = useQueryFilterParams();

  const { from: startDate, to: endDate } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );

  return useQuery({
    queryKey: ["useLHTotalSwaps", timestamp],
    queryFn: async ({ signal }) => {
      const data = elasticQueries.getTotalSwap(startDate, endDate);
      const response = await axios.post(
        `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search`,
        { ...data },
        { signal },
      );

      return response.data.hits.total.value;
    },
  });
};

export const useLHTotalUniqueSwappers = () => {
  const {
    query: { timestamp },
  } = useQueryFilterParams();

  const { from: startDate, to: endDate } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );

  return useQuery({
    queryKey: ["useLHTotalUniqueSwappers", timestamp],
    queryFn: async ({ signal }) => {
      const data = elasticQueries.getUniqueSwappers(startDate, endDate);
      const response = await axios.post(
        `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search`,
        { ...data },
        { signal },
      );

      return response.data.aggregations["0"].value;
    },
  });
};

function useLHDexMetric(metric: "volume" | "fees") {
  const {
    query: { timestamp },
  } = useQueryFilterParams();
  const { from, to } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );
  return useQuery({
    queryKey: ["liquidity-hub", "dex-metrics", timestamp],
    queryFn: ({ signal }) =>
      loadDexMetrics(
        async (query) => {
          const response = await axios.post(
            `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search`,
            query,
            { signal },
          );
          return response.data;
        },
        from,
        to,
      ),
    select: (rows) =>
      rows
        .map(({ partnerId, chainId, ...metrics }) => ({
          partnerId,
          chainId,
          value: metrics[metric],
        }))
        .sort((a, b) => b.value - a.value),
  });
}

export const useLHDexVolume = () => useLHDexMetric("volume");
export const useLHDexFees = () => useLHDexMetric("fees");

export const useLHQuotes = () => {
  const {
    query: {
      chain_id,
      user,
      partner_id,
      min_dollar_value,
      in_token,
      out_token,
      session_id,
      timestamp,
    },
  } = useQueryFilterParams();
  const { from: startDate, to: endDate } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );
  return useQuery({
    queryKey: [
      "useLiquidityHubQuotes",
      chain_id,
      user,
      partner_id,
      min_dollar_value,
      in_token,
      out_token,
      session_id,
      timestamp,
    ],
    queryFn: async ({ signal }) => {
      const fetchPaginated = async (page: number) => {
        const data = elasticQueries.getQuotes({
          startDate: startDate,
          endDate: endDate,
          page: page,
          limit: 2_000,
        });

        return fetchElastic<LiquidityHubQuote>(
          LIQUIDITY_HUB_ELASTIC_SERVER_URL,
          data,
          signal,
        );
      };

      const allResults: LiquidityHubQuote[] = [];
      let page = 0;
      let hasMore = true;

      while (hasMore) {
        const result = await fetchPaginated(page);
        if (result.length === 0) {
          hasMore = false;
        } else {
          allResults.push(...result);
          page++;
        }
      }

      const grouped = _.reduce(
        allResults,
        (result, quote) => {
          const { dex, chainId } = quote;

          // Initialize dex group if not exists
          if (!result[dex]) {
            result[dex] = {};
          }

          // Initialize chainId group if not exists
          if (!result[dex][chainId]) {
            result[dex][chainId] = [];
          }

          // Push quote into the correct group
          result[dex][chainId].push(quote);

          return result;
        },
        {} as Record<string, Record<number, typeof allResults>>,
      );

      return grouped;
    },
    refetchInterval: 60_000,
  });
};

export const useFailedSwaps = () => {
  const {
    query: { timestamp },
  } = useQueryFilterParams();
  const { from: startDate, to: endDate } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );
  return useQuery({
    queryKey: ["useFailedSwaps", timestamp],
    queryFn: async ({ signal }) => {
      const fetchPaginated = async (page: number) => {
        const data = elasticQueries.getSwaps({
          page: page,
          limit: 1_000,
          startDate: startDate,
          endDate: endDate,
          status: "failed",
        });

        return fetchElastic<LiquidityHubSwap>(
          LIQUIDITY_HUB_ELASTIC_SERVER_URL,
          data,
          signal,
        );
      };

      const allResults: LiquidityHubSwap[] = [];
      let page = 0;
      let hasMore = true;

      while (hasMore) {
        const result = await fetchPaginated(page);

        if (result.length === 0) {
          hasMore = false;
        } else {
          allResults.push(...result);
          page++;
        }
      }

      const grouped = _.reduce(
        allResults,
        (result, quote) => {
          const { dex, chainId } = quote;

          // Initialize dex group if not exists
          if (!result[dex]) {
            result[dex] = {};
          }

          // Initialize chainId group if not exists
          if (!result[dex][chainId]) {
            result[dex][chainId] = [];
          }

          // Push quote into the correct group
          result[dex][chainId].push(quote);

          return result;
        },
        {} as Record<string, Record<number, typeof allResults>>,
      );

      return grouped;
    },
    refetchInterval: 60_000,
    staleTime: Infinity,
  });
};

export const useDexSwapsCountByStatus = (
  dex: string,
  chainId: number,
  status: "success" | "failed",
) => {
  const {
    query: { timestamp },
  } = useQueryFilterParams();
  const { from: startDate, to: endDate } = useMemo(
    () => parseTimestampFromQuery(timestamp),
    [timestamp],
  );
  return useQuery({
    queryKey: ["useDexSwapsCountByStatus", timestamp, dex, chainId, status],
    queryFn: async ({ signal }) => {
      const data = elasticQueries.getSwapsCountByStatus({
        dex,
        chainId,
        startDate,
        endDate,
        status,
      });

      const result = await axios.post(
        `${LIQUIDITY_HUB_ELASTIC_SERVER_URL}/_search`,
        { ...data },
        { signal },
      );
      return result.data.aggregations.successSwaps.doc_count;
    },
  });
};
