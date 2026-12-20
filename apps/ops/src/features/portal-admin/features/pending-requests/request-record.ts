export interface SpotRequest {
  kind: "spot";
  feesWallet: string;
  partnerId?: string;
  status?: "pending" | "ready" | "approved" | "created";
}
export interface PerpsRequest {
  kind: "perps";
  partnerId: string;
  affiliateId?: string;
  chainIds: number[];
  integrationMode?: "ui" | "api";
  appUrl?: string;
  notification?: "telegram";
  notificationSkipped?: true;
  ownerWallets?: string[];
}
