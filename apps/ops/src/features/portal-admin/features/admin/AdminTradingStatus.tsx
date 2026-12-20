import { WorkspaceStatusBadge } from "../pending-requests/WorkspaceStatusBadge";
import { Skeleton } from "@/features/portal-admin/components/ui/skeleton";
import { validateDexUrl } from "@/features/portal-admin/lib/dex-url";
import { useRegistryStatus } from "../pending-requests/useRegistryStatus";
import type { AdminWorkspace } from "./admin-workspace";

function Status({ label }: { label: string }) {
  return (
    <span
      className={
        label === "Active"
          ? "font-medium text-(--link)"
          : "text-(--muted-foreground)"
      }
    >
      {label}
    </span>
  );
}
function Checking() {
  return (
    <span role="status" aria-label="Checking trading status">
      <Skeleton className="inline-block h-3 w-16" />
    </span>
  );
}
function SpotStatus({ workspace }: { workspace: AdminWorkspace }) {
  return workspace.status === "approved" ? (
    <WorkspaceStatusBadge status="approved" />
  ) : (
    <WorkspaceStatusBadge status="pending" label="Awaiting review" />
  );
}
function PerpsStatus({ workspace }: { workspace: AdminWorkspace }) {
  const api = workspace.integration === "api";
  const website = api ? undefined : workspace.website || undefined;
  const invalidSite = !!website && !!validateDexUrl(website);
  const registry = useRegistryStatus({
    partnerId: workspace.affiliateId ? "global" : (workspace.partnerId ?? ""),
    affiliateId: workspace.affiliateId ?? undefined,
    notification: "telegram",
    ownerWallets: workspace.owner ? [workspace.owner] : [],
    chainIds: workspace.chainIds ?? [],
    status: workspace.status,
    integrationMode: api ? "api" : "ui",
    appUrl: invalidSite ? undefined : website,
  });
  if (!api) {
    if (invalidSite) return <Status label="Invalid website URL" />;
    if (registry.workspaceStatus === "checking") return <Checking />;
    if (registry.ready) return <Status label="Active" />;
    return <WorkspaceStatusBadge status={registry.workspaceStatus} />;
  }
  if (
    !(workspace.affiliateId || workspace.partnerId) ||
    registry.isError ||
    registry.data === "access-unavailable"
  )
    return <Status label="Unavailable" />;
  if (registry.isPending) return <Checking />;
  if (registry.data === "active") return <Status label="Active" />;
  if (registry.data === "pending")
    return <WorkspaceStatusBadge status="pending" label="Dex ID pending" />;
  return <WorkspaceStatusBadge status="pending" label="Awaiting activation" />;
}
export function AdminTradingStatus({
  workspace,
}: {
  workspace: AdminWorkspace;
}) {
  if (workspace.reviewOnly)
    return <WorkspaceStatusBadge status="pending" label="Awaiting review" />;
  if (workspace.status === "cancelled") return <Status label="—" />;
  return workspace.product === "spot" ? (
    <SpotStatus workspace={workspace} />
  ) : (
    <PerpsStatus workspace={workspace} />
  );
}
