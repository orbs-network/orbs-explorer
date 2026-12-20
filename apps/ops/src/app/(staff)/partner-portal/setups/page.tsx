import { redirect } from "next/navigation";

import { AdminScreen } from "@/features/portal-admin/admin-screen";

export const metadata = { title: "Partner setups | Orbs Ops" };

export default async function SetupsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = new URLSearchParams();
  for (const [key, target] of Object.entries({
    status: "setupStatus",
    product: "setupProduct",
    search: "setupSearch",
  })) {
    const value = params[key];
    if (typeof value === "string" && value) next.set(target, value);
  }
  if (next.size) redirect("/partner-portal/setups?" + next);
  return <AdminScreen />;
}
