export const miniapps = {
  spot: {
    name: "Spot",
    home: "/spot",
    description: "Explore orders, trading activity, and execution outcomes.",
  },
  "partner-portal": {
    name: "Partner Portal",
    home: "/partner-portal",
    description: "Track visits, setup activity, and workspace submissions.",
  },
} as const;
export type MiniappId = keyof typeof miniapps;
