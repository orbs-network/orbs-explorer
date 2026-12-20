/** Numeric chain entries from Spot config.json; the "*" entry is shared defaults.
 * Snapshot: https://github.com/orbs-network/spot/blob/3b0fba9b91c696033a9d61b965ec4ed179b09c31/config.json
 * Display metadata is independent of perpetual lanes and wallet configuration.
 */
export const spotSupportedChains = [
  { id: 42161, name: "Arbitrum One", logo: "/portal-admin/chains/42161.svg" },
  { id: 43114, name: "Avalanche", logo: "/portal-admin/chains/43114.webp" },
  { id: 8453, name: "Base", logo: "/portal-admin/chains/8453.svg" },
  { id: 80094, name: "Berachain", logo: "/portal-admin/chains/80094.webp" },
  { id: 56, name: "BNB Smart Chain", logo: "/portal-admin/chains/56.svg" },
  { id: 1, name: "Ethereum", logo: "/portal-admin/chains/1.svg" },
  { id: 14, name: "Flare", logo: "/portal-admin/chains/14.webp" },
  { id: 999, name: "HyperEVM", logo: "/portal-admin/chains/999.webp" },
  { id: 57073, name: "Ink", logo: "/portal-admin/chains/57073.webp" },
  { id: 747474, name: "Katana", logo: "/portal-admin/chains/747474.webp" },
  { id: 59144, name: "Linea", logo: "/portal-admin/chains/59144.webp" },
  { id: 5000, name: "Mantle", logo: "/portal-admin/chains/5000.webp" },
  { id: 4326, name: "MegaETH", logo: "/portal-admin/chains/4326.webp" },
  { id: 143, name: "Monad", logo: "/portal-admin/chains/143.png" },
  { id: 10, name: "OP Mainnet", logo: "/portal-admin/chains/10.webp" },
  { id: 9745, name: "Plasma", logo: "/portal-admin/chains/9745.svg" },
  { id: 137, name: "Polygon", logo: "/portal-admin/chains/137.png" },
  { id: 4663, name: "Robinhood Chain", logo: "/portal-admin/chains/4663.jpg" },
  { id: 1329, name: "Sei Network", logo: "/portal-admin/chains/1329.svg" },
  { id: 146, name: "Sonic", logo: "/portal-admin/chains/146.png" },
  { id: 130, name: "Unichain", logo: "/portal-admin/chains/130.webp" },
  { id: 196, name: "X Layer", logo: "/portal-admin/chains/196.webp" },
] as const;

export function spotNetwork(id: number) {
  return {
    id,
    name:
      spotSupportedChains.find((chain) => chain.id === id)?.name ??
      "Chain " + id,
  };
}
