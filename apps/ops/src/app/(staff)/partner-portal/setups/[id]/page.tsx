import { AdminScreen } from "@/features/portal-admin/admin-screen";

export const metadata = { title: "Partner setup details | Orbs Ops" };
export default async function SetupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AdminScreen id={(await params).id} />;
}
