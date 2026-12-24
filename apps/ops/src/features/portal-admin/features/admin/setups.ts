import { spotNetwork } from "../../config/spot-chains";

export const products = ["spot", "perps"] as const;
export const statuses = ["pending", "approved", "cancelled"] as const;
export interface Setup {
  id: string;
  product: (typeof products)[number];
  status: (typeof statuses)[number];
  dexId: string;
  appName: string;
  type: "api" | "ui";
  feeWallet: string;
  createdAt: string;
  feeTenthsBps: number;
  chainIds: number[];
  dexUrl: string | null;
  pullRequest: number | null;
}

export function isSetup(value: unknown): value is Setup {
  if (!value || typeof value !== "object") return false;
  const row = value as Setup;
  return (
    products.includes(row.product) &&
    statuses.includes(row.status) &&
    (row.type === "api" || row.type === "ui") &&
    [row.id, row.dexId, row.appName, row.feeWallet, row.createdAt].every(
      (field) => typeof field === "string",
    ) &&
    Number.isFinite(Date.parse(row.createdAt)) &&
    Number.isFinite(row.feeTenthsBps) &&
    Array.isArray(row.chainIds) &&
    row.chainIds.every(Number.isSafeInteger) &&
    (row.dexUrl == null || typeof row.dexUrl === "string") &&
    (row.pullRequest == null || Number.isSafeInteger(row.pullRequest))
  );
}

export const setupColumns = {
  appName: "App",
  dexId: "Dex ID",
  product: "Product",
  feeWallet: "Fee wallet",
  feeTenthsBps: "Fee rate",
  networks: "Networks",
  status: "Approval",
  createdAt: "Created",
};
export type SortKey = keyof typeof setupColumns;
export const feeLabel = (row: Setup) => row.feeTenthsBps / 10 + " bps";
const compare = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export function setupDirectory(
  setups: Setup[],
  search: string,
  product: string,
  status: string,
  sort: SortKey,
  descending: boolean,
) {
  const terms = search.trim().toLowerCase().split(/\s+/);
  const counts = { spot: 0, perps: 0, pending: 0, approved: 0, cancelled: 0 };
  const rows = setups.flatMap((row) => {
    const networks = row.chainIds.map((id) => spotNetwork(id).name).join(", ");
    const text = [
      row.id,
      row.appName,
      row.dexId,
      row.feeWallet,
      row.type,
      row.product,
      row.status,
      row.dexUrl,
      row.pullRequest,
      networks,
      ...row.chainIds,
    ]
      .join(" ")
      .toLowerCase();
    if (!terms.every((term) => text.includes(term))) return [];
    const productMatch = product === "all" || row.product === product;
    const statusMatch = status === "all" || row.status === status;
    if (statusMatch) counts[row.product]++;
    if (productMatch) counts[row.status]++;
    return productMatch && statusMatch ? [{ ...row, networks }] : [];
  });
  rows.sort((a, b) => {
    const delta =
      sort === "createdAt"
        ? Date.parse(a.createdAt) - Date.parse(b.createdAt)
        : sort === "feeTenthsBps"
          ? a[sort] - b[sort]
          : compare.compare(String(a[sort]), String(b[sort]));
    return (descending ? -delta : delta) || compare.compare(a.id, b.id);
  });
  return { counts, rows };
}
