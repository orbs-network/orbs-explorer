"use client";
import { Button } from "@orbs/ui/controls/button";

import { useMemo } from "react";
import { TableRow, TableHead, TableCell } from "@orbs/ui/controls/table";
import { failureGroups } from "@/lib/failure-groups";
import { ContinuousTable } from "@/components/operations/continuous-table";
import { Panel } from "@/components/operations/primitives";
import { useOperationsData } from "@/components/operations/operations-view";
import {
  formatOrderUsd,
  formatShare,
} from "@/components/orders-overview/overview-display";
import { ViewTabs } from "@/components/view-tabs";
import { cellClass, inspectClass } from "./analytics-labels";

const placed = (time: number) =>
  Number.isFinite(time)
    ? new Date(time).toISOString().slice(0, 16).replace("T", " ")
    : "—";

function Patterns({ split }: { split: string }) {
  const { orders, inspectOrders } = useOperationsData();
  const rows = useMemo(() => failureGroups(orders, split), [orders, split]);
  const count = rows.reduce((n, row) => n + row.orders.length, 0);
  if (!count)
    return (
      <p className="text-sm">
        {orders.length
          ? "No currently failed orders."
          : "No orders in this scope."}
      </p>
    );
  return (
    <>
      <p className="text-sm">
        {count.toLocaleString()} failed out of {orders.length.toLocaleString()}{" "}
        placed ({formatShare(count, orders.length)}). Each share below uses all
        placed orders in these filters.
      </p>
      <p className="text-sm text-muted-foreground">
        Open a symptom to compare original reports. Matching messages may
        describe separate incidents. Placed value does not measure losses.
      </p>
      <ContinuousTable
        label={"Failure patterns by " + split}
        items={rows}
        itemKey={(row) => row.key}
        minWidth={800}
        header={
          <TableRow>
            {[
              "Reported symptom",
              "Failed · share",
              "Placed USD",
              "First placement (UTC)",
              "Last placement (UTC)",
            ].map((h) => (
              <TableHead className={cellClass} key={h} scope="col">
                {h}
              </TableHead>
            ))}
          </TableRow>
        }
        rowContent={(row) => (
          <>
            <TableHead scope="row" className="px-3 py-3">
              <Button
                variant="link"
                size="content"
                type="button"
                className={
                  inspectClass +
                  " block w-64 cursor-pointer whitespace-normal break-words text-sm text-link underline-offset-4 hover:underline"
                }
                onClick={() =>
                  inspectOrders(
                    ["Failed", row.reason, row.slice]
                      .filter(Boolean)
                      .join(" · "),
                    row.orders,
                  )
                }
              >
                {row.reason}
                {row.slice && (
                  <span className="block text-foreground">{row.slice}</span>
                )}
              </Button>
            </TableHead>
            <TableCell className={cellClass}>
              {row.orders.length} ·{" "}
              {formatShare(row.orders.length, orders.length)}
            </TableCell>
            <TableCell className={cellClass}>
              {row.priced ? formatOrderUsd(row.value) : "—"}
              {row.priced < row.orders.length && (
                <span className="block text-xs">
                  {row.priced}/{row.orders.length} priced
                </span>
              )}
            </TableCell>
            <TableCell className={cellClass}>{placed(row.first)}</TableCell>
            <TableCell className={cellClass}>{placed(row.last)}</TableCell>
          </>
        )}
      />
    </>
  );
}

export function FailurePatterns() {
  return (
    <Panel
      title="Failure patterns"
      description="Each currently failed order counts once. Use the app and network filters to narrow the results. Placement times exclude missing timestamps."
    >
      <ViewTabs
        label="Group failure symptoms"
        param="failure_split"
        tabs={[
          { value: "reason", label: "Symptom" },
          { value: "pair", label: "By pair" },
          { value: "day", label: "By placement day (UTC)" },
        ].map((tab) => ({ ...tab, content: <Patterns split={tab.value} /> }))}
      />
    </Panel>
  );
}
