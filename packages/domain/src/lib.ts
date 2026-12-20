import { createPublicClient, fallback, http } from "viem";
import * as chains from "viem/chains";
export { getPartner } from "./partners";
import { EXTRA_CHAINS } from "./extra-chains";

const getChain = (chainId?: number) => {
  if (!chainId) return undefined;
  return (
    Object.values(chains).find((network) => network.id === chainId) ??
    EXTRA_CHAINS.find((network) => network.id === chainId)
  );
};

export const getPublicClient = (
  chainId: number,
  rpcKey?: string,
  signal?: AbortSignal,
) => {
  const chain = getChain(chainId);
  if (!chain) return undefined;
  const rpcBaseUrl = process.env.NEXT_PUBLIC_RPC_URL?.trim();
  const rpcQuery = new URLSearchParams({
    chainId: String(chainId),
    appId: "debug-tool",
  });
  if (rpcKey?.trim()) rpcQuery.set("key", rpcKey.trim());
  const urls = [
    ...new Set([
      ...(rpcBaseUrl
        ? [`${rpcBaseUrl.replace(/\/$/, "")}/rpc?${rpcQuery}`]
        : []),
      ...chain.rpcUrls.default.http,
    ]),
  ];
  return createPublicClient({
    chain,
    // Keep metadata available when the proxy is unset, offline, or does not
    // support a chain. Bound each attempt to fit inside the token API timeout.
    transport: fallback(
      urls.map((url) =>
        http(url, {
          timeout: 3_000,
          retryCount: 0,
          // Preserve viem's per-attempt deadline alongside caller cancellation.
          fetchFn: signal
            ? (input, init) => {
                signal.throwIfAborted();
                return fetch(input, {
                  ...init,
                  signal: init?.signal
                    ? AbortSignal.any([signal, init.signal])
                    : signal,
                });
              }
            : undefined,
        }),
      ),
      { retryCount: 0 },
    ),
  }) as ReturnType<typeof createPublicClient>;
};
