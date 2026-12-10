import type { ReactNode } from "react";
import { PageHistoryProvider } from "@/components/page-history-provider";

export default function StaffLayout({ children }: { children: ReactNode }) {
  return <PageHistoryProvider>{children}</PageHistoryProvider>;
}
