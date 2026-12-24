import { useQuery } from "@tanstack/react-query";
import { AdminTableCell } from "./AdminTable";
import { Skeleton } from "@/features/portal-admin/components/ui/skeleton";
import { setupFees } from "./setup-fees";
import { products, type Setup } from "./setups";

const usd = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const usdc = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function AdminWorkspaceTotals({
  row,
  email,
}: {
  row: Setup;
  email: string;
}) {
  const fees = useQuery({
    queryKey: ["portal-setups", email, "fees", row.id, row.feeWallet],
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => setupFees(row, signal),
  });
  return (
    <>
      {products.map((product) => {
        const label = product === "spot" ? "Spot fees" : "Perps fees";
        const applicable = product === row.product;
        const reason = !applicable
          ? "Not applicable to this setup"
          : fees.isError || fees.data == null
            ? "Fee data unavailable"
            : undefined;
        const value = reason ? 0 : (fees.data ?? 0);
        const belowCent = value > 0 && value < 0.01;
        const amount = belowCent ? 0.01 : value;
        return (
          <AdminTableCell label={label} key={product} className="tabular-nums">
            {applicable && fees.isPending ? (
              <Skeleton
                className="inline-block h-3 w-14"
                aria-label={`Loading ${label}`}
              />
            ) : (
              <span
                title={
                  reason ?? (product === "perps" ? value + " USDC" : undefined)
                }
                className={reason ? "text-muted-foreground" : undefined}
              >
                {belowCent && "<"}
                {product === "spot"
                  ? usd.format(amount)
                  : usdc.format(amount) + " USDC"}
                {reason && <span className="sr-only"> ({reason})</span>}
              </span>
            )}
          </AdminTableCell>
        );
      })}
    </>
  );
}
