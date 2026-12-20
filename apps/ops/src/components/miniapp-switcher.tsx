"use client";

import { useRouter } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orbs/ui/controls/select";
import { miniapps, type MiniappId } from "@/lib/miniapps";

export function MiniappSwitcher({ active }: { active: MiniappId }) {
  const router = useRouter();
  return (
    <Select
      value={active}
      onValueChange={(id) => {
        if (Object.hasOwn(miniapps, id))
          router.push(miniapps[id as MiniappId].home);
      }}
    >
      <SelectTrigger
        aria-label={`Switch miniapp, current app: ${miniapps[active].name}`}
        className="h-8 w-fit gap-1.5 rounded-lg border-border/60 bg-control-background px-2 text-xs font-medium shadow-none hover:bg-control-hover sm:gap-2 sm:px-2.5 sm:text-sm"
      >
        <LayoutGrid
          aria-hidden
          className="hidden size-3.5 shrink-0 text-link sm:block"
        />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" sideOffset={4} className="min-w-40">
        {Object.entries(miniapps).map(([id, app]) => (
          <SelectItem
            key={id}
            value={id}
            className="min-h-9 data-[state=checked]:font-semibold"
          >
            {app.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
