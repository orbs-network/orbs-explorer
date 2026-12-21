import { canonicalPartnerId } from "@orbs/domain/partners";
import { getChainName } from "@orbs/domain/utils/utils";

// orbs-network/twap-bidder cf5275fde95e37c495110a1fffd1e9af981b3c1b
// Resolved metadata.base.json.js with Spot 2.16.0 and TWAP 2.8.0.
// Percent units. Only safo and backup select Spot and legacy TWAP respectively.
const universal = [
  1, 10, 14, 56, 130, 137, 143, 146, 999, 1329, 4326, 4663, 5000, 8453, 9745,
  42161, 43114, 57073, 59144, 80094, 747474,
];
type Fee = {
  percent: number;
  spot?: number[];
  twap?: number[];
  disabled?: number[];
  solverTwap?: boolean;
  exemptToken?: { chainId: number; address: string };
};

export const takerFees: Record<string, Fee> = {
  agent: { percent: 0, spot: universal },
  arbidex: { percent: 0, twap: [42161] },
  baseswap: { percent: 0, twap: [8453] },
  blackhole: {
    percent: 0.15,
    spot: [43114],
    twap: [43114],
    exemptToken: {
      chainId: 43114,
      address: "0xcd94a87696fac69edae3a70fe5725307ae1c43f6",
    },
  },
  chronos: { percent: 0, twap: [42161] },
  dragonswap: { percent: 0.25, twap: [1329] },
  ef: { percent: 0, spot: universal },
  external: { percent: 0.25, spot: universal },
  ginco: { percent: 0.25, spot: universal },
  h2finance: { percent: 0, twap: [388] },
  ht: { percent: 0, spot: universal },
  katana: { percent: 0, spot: [747474] },
  kinetix: { percent: 0, disabled: [2222] },
  kodiak: { percent: 0.17, spot: [80094, 4663], twap: [80094] },
  launch: { percent: 0, spot: universal },
  listed: { percent: 0.25, spot: [4663] },
  lynex: { percent: 0.25, spot: [59144], twap: [59144] },
  nami: { percent: 0.25, spot: universal },
  newera: { percent: 0.25, twap: [56] },
  omni: { percent: 0.25, twap: [42161, 8453] },
  orvex: { percent: 0.25, spot: [4663] },
  pancakeswap: {
    percent: 0.25,
    spot: [42161, 56, 59144, 8453],
    twap: [42161, 56, 59144, 8453],
    solverTwap: true,
  },
  pangolin: { percent: 0, spot: [43114, 143] },
  pangolindaas: { percent: 0, disabled: [43114] },
  quickswap: { percent: 0.25, spot: universal },
  ramses: { percent: 0.25, twap: [42161] },
  retro: { percent: 0, twap: [137] },
  ring: { percent: 0.25, spot: [1, 42161, 56, 8453, 999, 130, 4326] },
  shadowswap: { percent: 0.25, twap: [146] },
  sparkdex: { percent: 0.25, spot: [14], twap: [14] },
  spookyswap: { percent: 0.25, spot: [146], twap: [146] },
  sushiswap: {
    percent: 0,
    spot: [1, 42161, 8453, 747474],
    twap: [1, 42161, 8453, 747474],
  },
  swapx: { percent: 0.25, spot: [146], twap: [146] },
  syncswap: { percent: 0, twap: [324] },
  teafi: { percent: 0.25, twap: [137] },
  thena: { percent: 0.25, spot: [56], twap: [56], solverTwap: true },
  topaz: { percent: 0.25, spot: [56] },
  trebleswap: { percent: 0.25, spot: [8453] },
  utila: { percent: 0, spot: universal },
  yowie: { percent: 0.25, spot: [143] },
};

export type TakerProduct = "spot" | "twap";
export function configuredFeeDetails(
  partnerId: string,
  chainIds: string[] = [],
  product?: TakerProduct,
  { showNetworks = true } = {},
) {
  const id = canonicalPartnerId(partnerId).toLowerCase();
  const fee = takerFees[id === "shadow" ? "shadowswap" : id];
  if (!fee) return { lines: [] };
  const selected = chainIds.map(Number);
  const matches = (id: number) => !selected.length || selected.includes(id);
  if (fee.disabled?.some(matches)) return { lines: ["Disabled (0%)"] };
  const lines: string[] = [];
  for (const key of ["spot", "twap"] as const) {
    if (product && key !== product) continue;
    const chains = fee[key]?.filter(matches);
    if (!chains?.length) continue;
    const label = key === "spot" ? "Spot" : "TWAP (old)";
    const limited =
      selected.some((chain) => !chains.includes(chain)) ||
      (!product &&
        key === "twap" &&
        fee.spot?.some((chain) => matches(chain) && !chains.includes(chain)));
    const networks = showNetworks && limited
      ? " on " +
        chains
          .map((chain) => getChainName(chain) ?? `Network ${chain}`)
          .join(", ")
      : "";
    lines.push(
      `${product ? "" : label + " "}${fee.percent}%${networks}`,
    );
  }
  const token =
    lines.length && fee.exemptToken && matches(fee.exemptToken.chainId)
      ? fee.exemptToken
      : undefined;
  return { lines, token };
}

export function configuredFees(...args: Parameters<typeof configuredFeeDetails>) {
  const { lines, token } = configuredFeeDetails(...args);
  return token ? [...lines, `0% if either token is ${token.address}`] : lines;
}
