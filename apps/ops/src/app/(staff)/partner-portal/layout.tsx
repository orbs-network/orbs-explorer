import type { ReactNode } from "react";
import { MiniappShell } from "@/components/miniapp-shell";
export default function Layout({ children }: { children: ReactNode }) {
  return <MiniappShell app="partner-portal">{children}</MiniappShell>;
}
