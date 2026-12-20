import type { ReactNode } from "react";
import { PageHistoryProvider } from "@/components/page-history-provider";

import { requireStaffUser } from "@/lib/auth";

export default async function StaffLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireStaffUser();
  return <PageHistoryProvider>{children}</PageHistoryProvider>;
}
