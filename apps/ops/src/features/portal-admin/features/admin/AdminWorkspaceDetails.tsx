import Link from "next/link";
import { portalFetch } from "../../lib/telemetry/portal-fetch";
import { WorkspaceStatusBadge } from "../pending-requests/WorkspaceStatusBadge";
import { useQuery } from "@tanstack/react-query";
import { Activity, BarChart3, Layers2, LayoutDashboard } from "lucide-react";
import { Tabs } from "radix-ui";
import { Button } from "@orbs/ui/controls/button";
import { ContentSkeleton } from "@/features/portal-admin/components/ContentSkeleton";
import { WorkspaceOverview } from "./WorkspaceOverview";
import {
  replaceSearchParam,
  useSearchLocation,
} from "@/features/portal-admin/hooks/useSearchLocation";
import { SetupAnalytics } from "../pending-requests/SetupAnalytics";
import { AdminTradingStatus } from "./AdminTradingStatus";
import {
  workspaceStatusLabel,
  type AdminWorkspaceDetail,
} from "./admin-workspace";

import { userErrorMessage } from "@/features/portal-admin/lib/error-message";

function WorkspaceRecord({
  workspace: w,
}: {
  workspace: AdminWorkspaceDetail;
}) {
  const section =
    new URLSearchParams(useSearchLocation()).get("section") === "analytics"
      ? "analytics"
      : "details";
  const scope =
    w.product === "perps"
      ? {
          kind: "perps" as const,
          affiliateId: w.affiliateId ?? undefined,
          partnerId: w.affiliateId ? "global" : (w.partnerId ?? "global"),
          chainIds: w.chainIds,
        }
      : {
          kind: "spot" as const,
          partnerId: w.partnerId ?? undefined,
          feesWallet: w.revenueWallet ?? "",
        };
  return (
    <article className="min-w-0">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
            {w.name}
          </h2>
          <span className="rounded-full bg-(--accent) px-3 py-1 text-xs font-medium capitalize">
            {w.product}
          </span>
        </div>
        <dl className="m-0 grid w-full grid-cols-2 divide-x divide-(--border) rounded-xl border border-(--border) bg-(--card) py-3 sm:w-auto sm:grid-cols-[auto_auto]">
          <div className="min-w-0 px-4">
            <dt className="flex items-center gap-1.5 text-xs text-(--muted-foreground)">
              <Layers2 size={14} aria-hidden="true" />
              Workspace status
            </dt>
            <dd className="m-0 mt-1 text-sm font-semibold capitalize">
              {w.status === "pending" ? (
                <WorkspaceStatusBadge status="pending" />
              ) : (
                workspaceStatusLabel(w)
              )}
            </dd>
          </div>
          <div className="min-w-0 px-4">
            <dt className="flex items-center gap-1.5 text-xs text-(--muted-foreground)">
              <Activity size={14} aria-hidden="true" />
              Trading status
            </dt>
            <dd className="m-0 mt-1 text-sm font-semibold">
              <AdminTradingStatus workspace={w} />
            </dd>
          </div>
        </dl>
      </header>
      {w.reviewOnly ? (
        <WorkspaceOverview workspace={w} />
      ) : (
        <Tabs.Root
          value={section}
          onValueChange={(value) =>
            replaceSearchParam("section", value === "analytics" ? value : null)
          }
        >
          <Tabs.List
            aria-label="Workspace sections"
            className="mb-4 flex gap-2 border-b border-(--border)"
          >
            {(
              [
                ["details", "Details", LayoutDashboard],
                ["analytics", "Analytics", BarChart3],
              ] as const
            ).map(([value, label, Icon]) => (
              <Tabs.Trigger
                key={value}
                value={value}
                className="-mb-px inline-flex min-h-11 items-center gap-2 border-0 border-b-2 border-transparent bg-transparent px-3 text-sm font-medium text-(--muted-foreground) hover:text-(--link) focus-visible:outline-2 focus-visible:outline-(--ring) data-[state=active]:border-(--link) data-[state=active]:text-(--link)"
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          <Tabs.Content value="details">
            <WorkspaceOverview workspace={w} />
          </Tabs.Content>
          <Tabs.Content value="analytics">
            <SetupAnalytics request={scope} />
          </Tabs.Content>
        </Tabs.Root>
      )}
    </article>
  );
}

export function AdminWorkspaceDetails({
  id,
  email,
}: {
  id: string;
  email: string;
}) {
  const query = useQuery({
    queryKey: ["admin-workspaces", email, "detail", id],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }): Promise<AdminWorkspaceDetail | null> => {
      const response = await portalFetch("/api/admin-requests", {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "workspace", id }),
      });
      if (response.status === 401) window.location.reload();
      if (response.status === 404) return null;
      if (!response.ok)
        throw new Error("Workspace details could not be loaded.");
      return response.json();
    },
  });
  return (
    <section className="mt-4 grid gap-4">
      <Link
        href="/partner-portal/setups"
        className="inline-flex min-h-11 items-center justify-self-start text-sm text-(--link) hover:underline"
      >
        ← All setups
      </Link>
      {query.isPending ? (
        <ContentSkeleton label="Loading workspace details" />
      ) : query.isError ? (
        <div role="alert">
          {userErrorMessage(query.error, "Couldn’t load this workspace.")}{" "}
          <Button variant="ghost" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      ) : query.data ? (
        <WorkspaceRecord workspace={query.data} />
      ) : (
        <p role="status">Workspace not found.</p>
      )}
    </section>
  );
}
