import type { ReactNode } from "react";
import { MiniappShell } from "@/components/miniapp-shell";
import { SpotNavigation } from "@/components/spot-navigation";
export const metadata = { title: "Orbs Spot" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <MiniappShell app="spot" navigation={SpotNavigation}>
      {children}
    </MiniappShell>
  );
}
