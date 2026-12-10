import type { ReactNode } from "react";
import {
  TableBody,
  TableRow,
  TableCell,
  TableHead,
  TableHeader,
} from "@orbs/ui/controls/table";
import { TableFrame } from "@/components/operations/primitives";

export function PortalTable({
  label,
  columns,
  rows,
  empty = "No matching events.",
}: {
  label: string;
  columns: string[];
  rows: { key: string; cells: ReactNode[] }[];
  empty?: string;
}) {
  return (
    <TableFrame label={label}>
      <TableHeader>
        <TableRow className="cursor-default">
          {columns.map((column) => (
            <TableHead scope="col" key={column}>
              {column}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length ? (
          rows.map((row) => (
            <TableRow className="cursor-default" key={row.key}>
              {row.cells.map((value, i) => (
                <TableCell className="text-left tabular-nums" key={columns[i]}>
                  {value}
                </TableCell>
              ))}
            </TableRow>
          ))
        ) : (
          <TableRow className="cursor-default">
            <TableCell
              colSpan={columns.length}
              className="text-muted-foreground"
            >
              {empty}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </TableFrame>
  );
}
