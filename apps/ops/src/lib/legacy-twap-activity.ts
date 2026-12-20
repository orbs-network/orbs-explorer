import {
  getOrderProgress,
  getPartnerIdentifier,
  LEGACY_EXCHANGES_MAP,
  THE_GRAPH_ORDERS_API,
  type Config,
} from "@orbs-network/twap-sdk";

type Creation = {
  id: string;
  Contract_id: string;
  blockTimestamp: string;
  ask_deadline: string;
  ask_srcAmount: string;
  dollarValueIn: string | null;
  srcTokenSymbol?: string;
  dstTokenSymbol?: string;
  ask_srcToken?: string;
  ask_dstToken?: string;
  maker?: string;
  transactionHash?: string;
};
type Fill = { id: string; TWAP_id: string; srcAmountIn: string };
type Status = { id: string; twapId: string; status: string | null };

export type LegacyOrderRow = {
  id: string;
  contract: string;
  chainId: number;
  placed: number;
  deadline: number;
  progress: number;
  inputSymbol?: string;
  outputSymbol?: string;
  inputToken?: string;
  outputToken?: string;
  maker?: string;
  transactionHash?: string;
  usd?: number;
  status: keyof LegacyActivity["outcomes"];
};

export type LegacyActivity = {
  orders?: LegacyOrderRow[];
  totalOrders: number;
  totalUsd: number;
  pricedOrders: number;
  previousOrders?: number;
  previousUsd?: number;
  previousPriced?: number;
  outcomeValues?: Partial<
    Record<keyof LegacyActivity["outcomes"], { priced: number; usd: number }>
  >;
  lastPlaced?: number;
  outcomes: {
    completed: number;
    active: number;
    expired: number;
    cancelled: number;
  };
};

// The SDK's paginated reader returns accumulated pages on errors. For an
// aggregate, fail the affected deployment instead of reporting a partial total.
async function* graphPages<T extends { id: string }>(
  endpoint: string,
  entity: "orderCreateds" | "statusNews" | "statuses" | "orderFilleds",
  filters: string,
  fields: string,
  signal: AbortSignal,
) {
  let cursor = "";
  while (true) {
    signal.throwIfAborted();
    const after = cursor ? `id_gt: ${JSON.stringify(cursor)}` : "";
    const query = `{ ${entity}(first: 1000, orderBy: id, orderDirection: asc,
      where: { ${filters} ${after} }) { id ${fields} } }`;
    const response = await fetch(endpoint, {
      method: "POST",
      body: JSON.stringify({ query }),
      headers: { "Content-Type": "application/json" },
      signal,
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Subgraph request failed");
    const data = await response.json();
    const page: T[] = data.data?.[entity];
    if (data.errors?.length || !Array.isArray(page))
      throw new Error("Invalid subgraph response");
    yield page;
    if (page.length < 1000) break;
    const next = page.at(-1)?.id;
    if (!next || next === cursor) throw new Error("Invalid subgraph cursor");
    cursor = next;
  }
}

async function loadOutcomes(
  endpoint: string,
  orders: Creation[],
  contract: string,
  exchanges: string,
  signal: AbortSignal,
) {
  const ids = orders.map((order) => {
    if (!/^\d+$/.test(order.Contract_id)) throw new Error("Invalid TWAP ID");
    return order.Contract_id;
  });
  const statuses = new Map<string, string | null>();
  const filled = new Map<string, bigint>();
  // Linea still serves the single-contract schema, keyed by order ID.
  const statusPages = contract
    ? graphPages<Status>(
        endpoint,
        "statusNews",
        `${contract} twapId_in: ${JSON.stringify(ids)}`,
        "twapId status",
        signal,
      )
    : graphPages<Status>(
        endpoint,
        "statuses",
        `id_in: ${JSON.stringify(ids)}`,
        "status",
        signal,
      );
  const fillPages = graphPages<Fill>(
    endpoint,
    "orderFilleds",
    `${contract} ${exchanges} TWAP_id_in: [${ids.join(",")}]`,
    "TWAP_id srcAmountIn",
    signal,
  );
  await Promise.all([
    (async () => {
      for await (const page of statusPages)
        for (const row of page)
          statuses.set(String(row.twapId ?? row.id), row.status);
    })(),
    (async () => {
      for await (const page of fillPages)
        for (const row of page) {
          const id = String(row.TWAP_id);
          filled.set(
            id,
            (filled.get(id) ?? BigInt(0)) + BigInt(row.srcAmountIn),
          );
        }
    })(),
  ]);
  return { statuses, filled };
}

export async function getLegacyActivity(
  configs: Config[],
  end: number,
  days: number | undefined,
  signal: AbortSignal,
  includeOrders = false,
  orderId?: string,
): Promise<LegacyActivity> {
  const start = days && !orderId ? end - days * 86400 : 0;
  const since = days && !orderId ? start - days * 86400 : 0;
  const result: LegacyActivity = {
    ...(includeOrders && { orders: [] }),
    totalOrders: 0,
    totalUsd: 0,
    pricedOrders: 0,
    previousOrders: days ? 0 : undefined,
    previousUsd: days ? 0 : undefined,
    previousPriced: days ? 0 : undefined,
    outcomeValues: {},
    outcomes: { completed: 0, active: 0, expired: 0, cancelled: 0 },
  };
  await Promise.all(
    configs.map(async (config) => {
      const endpoint = THE_GRAPH_ORDERS_API[config.chainId];
      if (!endpoint) throw new Error("Unsupported subgraph network");
      const addresses = [
        config.exchangeAddress,
        ...(LEGACY_EXCHANGES_MAP[getPartnerIdentifier(config)] ?? []),
      ];
      const exchanges = `exchange_in: ${JSON.stringify(addresses.map((address) => address.toLowerCase()))}`;
      const contract =
        config.chainId === 59144
          ? ""
          : `twapAddress: "${config.twapAddress.toLowerCase()}"`;
      const pages = graphPages<Creation>(
        endpoint,
        "orderCreateds",
        `${contract} ${exchanges} ${orderId ? "Contract_id: " + JSON.stringify(orderId) : ""} blockTimestamp_gte: ${since} blockTimestamp_lte: ${end}`,
        "Contract_id blockTimestamp ask_deadline ask_srcAmount dollarValueIn" +
          (orderId
            ? " srcTokenSymbol dstTokenSymbol ask_srcToken ask_dstToken maker transactionHash"
            : ""),
        signal,
      );
      async function summarizePage(page: Creation[]) {
        const current = page.filter(
          (order) => Number(order.blockTimestamp) >= start,
        );
        if (days)
          result.previousOrders =
            (result.previousOrders ?? 0) + page.length - current.length;
        if (days)
          for (const order of page) {
            if (Number(order.blockTimestamp) >= start) continue;
            const usd = Number(order.dollarValueIn);
            if (Number.isFinite(usd) && usd > 0) {
              result.previousUsd! += usd;
              result.previousPriced!++;
            }
          }
        if (!current.length) return;
        const { statuses, filled } = await loadOutcomes(
          endpoint,
          current,
          contract,
          exchanges,
          signal,
        );
        for (const order of current) {
          const id = String(order.Contract_id);
          const status = statuses.get(id);
          const progress = getOrderProgress(
            order.ask_srcAmount,
            String(filled.get(id) ?? BigInt(0)),
          );
          const outcome =
            progress === 100 || status === "COMPLETED"
              ? "completed"
              : status === "CANCELED"
                ? "cancelled"
                : Number(order.ask_deadline) > end
                  ? "active"
                  : "expired";
          result.outcomes[outcome]++;
          result.totalOrders++;
          const usd = Number(order.dollarValueIn);
          if (Number.isFinite(usd) && usd > 0) {
            const values = (result.outcomeValues![outcome] ??= {
              priced: 0,
              usd: 0,
            });
            values.priced++;
            values.usd += usd;
            result.totalUsd += usd;
            result.pricedOrders++;
          }
          result.orders?.push({
            id,
            contract: config.twapAddress,
            chainId: config.chainId,
            placed: Number(order.blockTimestamp) * 1000,
            status: outcome,
            deadline: Number(order.ask_deadline) * 1000,
            progress,
            inputSymbol: order.srcTokenSymbol,
            outputSymbol: order.dstTokenSymbol,
            inputToken: order.ask_srcToken,
            outputToken: order.ask_dstToken,
            maker: order.maker,
            transactionHash: order.transactionHash,
            usd: Number.isFinite(usd) && usd > 0 ? usd : undefined,
          });
          result.lastPlaced = Math.max(
            result.lastPlaced ?? 0,
            Number(order.blockTimestamp) * 1000,
          );
        }
      }
      // Bound concurrent outcome lookups for large histories. Consume each
      // cursor once and wait for every in-flight page before returning totals.
      const workers = Array.from({ length: days ? 1 : 4 }, async () => {
        for await (const page of pages) await summarizePage(page);
      });
      await Promise.all(workers);
    }),
  );
  result.orders?.sort(
    (a, b) =>
      b.placed - a.placed || a.chainId - b.chainId || a.id.localeCompare(b.id),
  );
  return result;
}
