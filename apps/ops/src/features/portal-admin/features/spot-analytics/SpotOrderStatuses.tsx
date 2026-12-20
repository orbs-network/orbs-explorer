import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@orbs/ui/controls/table";
import type { OrderActivity } from "./order-activity";
import type { SpotOrderStatus } from "./order-status";

const statuses: { key: SpotOrderStatus; label: string; color: string }[] = [
  { key: "completed", label: "Completed", color: "var(--chart-2)" },
  { key: "partial", label: "Partially completed", color: "var(--primary)" },
  { key: "open", label: "Open", color: "var(--link)" },
  { key: "cancelled", label: "Cancelled", color: "var(--muted-foreground)" },
  { key: "expired", label: "Expired", color: "var(--status-warning)" },
  { key: "failed", label: "Failed", color: "var(--destructive)" },
  { key: "other", label: "Other", color: "var(--muted)" },
];
const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
});
const integer = new Intl.NumberFormat();
const percent = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 1,
});

export function SpotOrderStatuses({
  counts,
  valuesByStatus,
  total,
}: Pick<OrderActivity, "counts" | "valuesByStatus" | "total">) {
  const shown = statuses.filter(
    (item) =>
      counts[item.key] > 0 || (item.key !== "other" && item.key !== "partial"),
  );
  return (
    <>
      <div
        className="mt-2 flex h-2 overflow-hidden rounded-full bg-(--secondary)"
        aria-hidden="true"
      >
        {total > 0
          ? shown.map(({ key, color }) =>
              counts[key] > 0 ? (
                <span
                  key={key}
                  className="h-full border-r-2 border-(--card) last:border-r-0"
                  style={{
                    width: `${(counts[key] / total) * 100}%`,
                    background: color,
                  }}
                />
              ) : null,
            )
          : null}
      </div>
      <Table
        containerProps={{ className: "mt-3" }}
        aria-label="Order outcomes by count and placed value"
        className="text-right leading-5 tabular-nums"
      >
        <TableHeader className="text-(--muted-foreground)">
          <TableRow className="border-b border-(--border) [&>th]:py-2 [&>th]:font-medium">
            <TableHead scope="col" className="text-left">
              Outcome
            </TableHead>
            <TableHead scope="col" className="pl-2">
              Orders
            </TableHead>
            <TableHead scope="col" className="pl-2">
              Share
            </TableHead>
            <TableHead scope="col" className="pl-2">
              Value (USD)
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-(--border)">
          {shown.map(({ key, label, color }) => {
            const count = counts[key];
            const value = valuesByStatus[key];
            return (
              <TableRow key={key}>
                <TableHead scope="row" className="py-2 text-left font-medium">
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: color }}
                    />
                    {label}
                  </span>
                </TableHead>
                <TableCell className="py-2 pl-2">
                  {integer.format(count)}
                </TableCell>
                <TableCell className="py-2 pl-2 text-(--muted-foreground)">
                  {total ? percent.format(count / total) : "—"}
                </TableCell>
                <TableCell className="py-2 pl-2 font-medium">
                  {value || count === 0 ? (
                    currency.format(value?.usd ?? 0)
                  ) : (
                    <span className="font-normal text-(--muted-foreground)">
                      Unpriced
                    </span>
                  )}
                  {value && value.priced < count && (
                    <span className="block font-normal text-(--muted-foreground)">
                      {integer.format(value.priced)} of {integer.format(count)}{" "}
                      priced
                    </span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </>
  );
}
