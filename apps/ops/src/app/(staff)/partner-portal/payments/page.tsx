import { Page } from "@/components/page";
import { AdminNavigation } from "@/features/portal-admin/admin-navigation";
import { PaymentLookup } from "@/features/portal-admin/payment-lookup";

export const metadata = { title: "Payment lookup | Orbs Ops" };

export default function PaymentsPage() {
  return (
    <Page className="space-y-4">
      <AdminNavigation view="payments" />
      <PaymentLookup />
    </Page>
  );
}
