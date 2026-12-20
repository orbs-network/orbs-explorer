import { isHash } from "viem";
import type { LiquidityHubQuote } from "./types";
import { elasticQueries } from "./elastic-queries";
import { LIQUIDITY_HUB_ELASTIC_SERVER_URL } from "../consts";
import { fetchElastic } from "../api/fetch-elastic";
import type { LiquidityHubSwap } from "./types";

export async function getLiquidityHubTx(
  identifier: string,
  signal?: AbortSignal,
) {
  let query;
  if (isHash(identifier)) {
    query = elasticQueries.getSwapByTxHash(identifier);
  } else {
    query = elasticQueries.getSwapById(identifier);
  }

  const response = await fetchElastic<LiquidityHubSwap>(
    LIQUIDITY_HUB_ELASTIC_SERVER_URL,
    query,
    signal,
  );

  const swap = response[0];
  if (!swap) return;
  const { sessionId } = swap;

  let quotes: LiquidityHubQuote[] = [];
  const warnings: string[] = [];
  try {
    quotes = await fetchElastic<LiquidityHubQuote>(
      LIQUIDITY_HUB_ELASTIC_SERVER_URL,
      elasticQueries.getSwapQuotesById(sessionId),
      signal,
    );
  } catch {
    warnings.push("Quote history is currently unavailable.");
  }
  signal?.throwIfAborted();
  return { swap, quotes, quote: quotes.at(-1), warnings };
}
