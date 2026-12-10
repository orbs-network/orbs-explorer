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
        className="w-fit gap-2 px-2.5 sm:min-w-40"
      >
        <LayoutGrid
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" sideOffset={4} className="min-w-40">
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
