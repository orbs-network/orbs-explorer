import { arbitrum, base, bsc, linea, mainnet, sonic } from "viem/chains";

export const LIQUIDITY_HUB_PARTNER_CHAINS = {
  swapx: [sonic.id],
  quickswap: [mainnet.id, base.id],
  spookyswap: [sonic.id],
  lynex: [linea.id],
  thena: [bsc.id],
  arbidex: [arbitrum.id],
  baseswap: [base.id],
};