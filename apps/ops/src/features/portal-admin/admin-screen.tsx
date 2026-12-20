import { AdminNavigation } from "./admin-navigation";
import { requirePortalUser } from "@/lib/auth";
import { Page } from "@/components/page";
import { AdminClient } from "./admin-client";

export async function AdminScreen({ id }: { id?: string }) {
  const user = await requirePortalUser();
  return (
    <Page className="space-y-4">
      <AdminNavigation view="setups" />
      <AdminClient email={user.email} id={id} />
    </Page>
  );
}
