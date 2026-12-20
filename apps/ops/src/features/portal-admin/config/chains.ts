import { mainnet, optimism } from "viem/chains";
import { http } from "wagmi";
import type { Chain } from "viem";

import { RPC_TIMEOUT_MS } from "./rpc-timeout";
import { supportedChains } from "./supported-chains";
export { chainById } from "./supported-chains";

/**
 * Every network the wallet connection accepts. Ethereum and Optimism are not
 * trading networks, but keeping them avoids network-switch prompts when a
 * wallet on one of them connects to log in or sign a message.
 */
export const walletChains = [...supportedChains, mainnet, optimism] as const;

export const chainLogo = (id: number) =>
  `/portal-admin/chains/${id}.${({ 137: "png", 143: "png", 146: "png", 4663: "jpg" } as Record<number, string>)[id] ?? "svg"}`;
export const getTransport = (chain: Chain) =>
  http(chain.rpcUrls.default.http[0], {
    timeout: RPC_TIMEOUT_MS,
    retryCount: 1,
    batch: { batchSize: 50, wait: 10 },
  });
