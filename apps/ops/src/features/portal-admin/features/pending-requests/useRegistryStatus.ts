import type { PartnerActivationStatus } from "../onboarding/registry-status";
import { useQuery } from "@tanstack/react-query";
import { activationOptions } from "../onboarding/activation-query";
import type { WorkspaceStatus } from "./WorkspaceStatusBadge";
import type { PerpsRequest } from "./request-record";

export type WebsiteApproval =
  | "checking"
  | "approved"
  | "pending"
  | "unavailable";

type StatusRequest = Pick<
  PerpsRequest,
  | "partnerId"
  | "affiliateId"
  | "integrationMode"
  | "appUrl"
  | "chainIds"
  | "notification"
  | "notificationSkipped"
  | "ownerWallets"
> & { status?: string };

/** Admin details have no wallet catalog. My setups already includes activation. */
export function useRegistryStatus(request: StatusRequest) {
  const eligible = request.integrationMode === "api" || !!request.appUrl;
  const query = useQuery({
    ...activationOptions(
      eligible ? { ...request, owner: request.ownerWallets?.[0] } : {},
    ),
    enabled: eligible,
  });
  return {
    ...query,
    ...perpsSetupStatus(
      request,
      query.isError ? undefined : query.data,
      eligible && query.isPending,
    ),
  };
}

export function perpsSetupStatus(
  request: StatusRequest,
  activation?: PartnerActivationStatus,
  checking = false,
) {
  const ui = request.integrationMode === "ui";
  const unavailable =
    !checking && (!activation || activation === "access-unavailable");
  const reviewed = request.status === "approved";
  const websiteApproval: WebsiteApproval | undefined =
    !ui || !request.appUrl
      ? undefined
      : !reviewed
        ? "pending"
        : unavailable
          ? "unavailable"
          : checking
            ? "checking"
            : request.affiliateId && activation === "active"
              ? "approved"
              : "pending";
  const ready =
    activation === "active" && (ui ? websiteApproval === "approved" : reviewed);
  const workspaceStatus: WorkspaceStatus =
    ui && !request.appUrl
      ? "url-needed"
      : request.status === "pending"
        ? "review-pending"
        : unavailable
          ? "error"
          : checking
            ? "checking"
            : ready
              ? "ready"
              : ui
                ? "review-pending"
                : reviewed
                  ? "approved"
                  : "pending";
  return { ready, websiteApproval, workspaceStatus };
}
