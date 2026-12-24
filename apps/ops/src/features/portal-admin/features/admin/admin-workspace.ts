export const ADMIN_PAGE_SIZE = 12;

export interface AdminWorkspace {
  id: string;
  name: string;
  product: "spot" | "perps";
  status: "created" | "pending" | "approved" | "cancelled";
  createdAt: string;
  owner: string | null;
  funded?: boolean;
  reviewOnly?: boolean;
  claimedWallet?: string | null;
  requestedPartnerId?: string | null;
  partnerId: string | null;
  affiliateId: string | null;
  website: string | null;
  integration: "ui" | "api" | "existing" | null;
  chainIds: number[];
}

export function workspaceStatusLabel(workspace: AdminWorkspace) {
  // GitHub review is separate from the Perps server allowing the website.
  if (
    workspace.product === "perps" &&
    workspace.integration === "ui" &&
    workspace.status === "approved"
  )
    return "Merged";
  return {
    created: "Created",
    pending: "Pending",
    approved: "Approved",
    cancelled: "Cancelled",
  }[workspace.status];
}

export function adminWorkspacePath(id: string) {
  return `/partner-portal/setups/${encodeURIComponent(id)}`;
}

export interface AdminWorkspaceDetail extends AdminWorkspace {
  registration: {
    user: string;
    partnerId: string;
    code: string;
    feeTenthsBps: number;
    timestamp: number;
    signature: string;
  } | null;
  revenueWallet: string | null;
  owners: string[];
  fee: number | null;
  spotNetworks: { id: number; name: string }[] | null;
  version: number;
  pullRequest?: number;
  approvedAt: string | null;
  approvedBy: string | null;
  manualCredit: boolean;
  depositHash: string | null;
  depositChain: number | null;
  depositAmountUsdc: string | null;
  policyVersion: string | null;
}

// Only export the six fields from the staff API's verified registration.
export function registrationJson(
  registration: NonNullable<AdminWorkspaceDetail["registration"]>,
  indent?: number,
) {
  const { user, partnerId, code, feeTenthsBps, timestamp, signature } =
    registration;
  return JSON.stringify(
    { user, partnerId, code, feeTenthsBps, timestamp, signature },
    null,
    indent,
  );
}
