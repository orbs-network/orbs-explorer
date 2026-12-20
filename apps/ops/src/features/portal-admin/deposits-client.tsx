"use client";

import { RainbowKitProvider } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";
import { WagmiProvider } from "wagmi";
import { AdminDeposits } from "./features/admin/AdminDeposits";
import { wagmiConfig, restoreWalletSession } from "./config/wagmi";

export default function DepositsClient({ email }: { email: string }) {
  return (
    <WagmiProvider config={wagmiConfig} reconnectOnMount={restoreWalletSession}>
      <RainbowKitProvider>
        <AdminDeposits email={email} />
      </RainbowKitProvider>
    </WagmiProvider>
  );
}
