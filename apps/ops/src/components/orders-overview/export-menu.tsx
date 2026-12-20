"use client";

import { ChevronDown, Download, FileJson, FileSpreadsheet } from "lucide-react";
import { Button } from "@orbs/ui/controls/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@orbs/ui/controls/dropdown-menu";

export function ExportMenu({
  disabled,
  label,
  description,
  kind = "Download",
  onExport,
}: {
  disabled?: boolean;
  label: string;
  description?: string;
  kind?: string;
  onExport: (format: "csv" | "json") => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-label={label}
          className="group h-9 gap-2 px-3 text-sm data-[state=open]:bg-control-hover"
        >
          <Download aria-hidden className="size-4" />
          Export
          <ChevronDown
            aria-hidden
            className="size-3.5 text-muted-foreground group-data-[state=open]:rotate-180"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className={description ? "w-60 max-w-[calc(100vw-1rem)]" : "w-48"}
      >
        {description && (
          <DropdownMenuLabel className="mb-1 border-b px-2.5 py-2 text-xs font-normal leading-relaxed text-muted-foreground">
            {description}
          </DropdownMenuLabel>
        )}
        <DropdownMenuItem onSelect={() => onExport("csv")}>
          <FileSpreadsheet aria-hidden />
          {kind} CSV
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onExport("json")}>
          <FileJson aria-hidden />
          {kind} JSON
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
