import type { ReactNode } from "react";
import { MiniappShell } from "@/components/miniapp-shell";
import { requirePortalUser } from "@/lib/auth";
export default async function Layout({ children }: { children: ReactNode }) {
  await requirePortalUser();
  return <MiniappShell app="partner-portal">{children}</MiniappShell>;
}
