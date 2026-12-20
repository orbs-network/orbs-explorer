import { Page } from "@/components/page";
import { AdminNavigation } from "@/features/portal-admin/admin-navigation";
import { PaymentLookup } from "@/features/portal-admin/payment-lookup";

export const metadata = { title: "Payment lookup | Orbs Ops" };

export default function PaymentsPage() {
  return (
    <Page className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Payment lookup</h1>
      <AdminNavigation view="payments" />
      <PaymentLookup />
    </Page>
  );
}
