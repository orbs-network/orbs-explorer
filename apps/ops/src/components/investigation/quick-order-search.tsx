"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Search } from "lucide-react";
import { Button } from "@orbs/ui/controls/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orbs/ui/controls/dialog";
import { OrderLookup } from "./order-lookup";
import { useOrderNavigationScope } from "@/hooks/use-order-navigation-scope";

// The keyboard platform is fixed for the lifetime of the page.
const subscribe = () => () => {};
const orderShortcut = () =>
  /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

export function QuickOrderSearch() {
  const navigationScope = useOrderNavigationScope();
  const [open, setOpen] = useState(false);
  const shortcut = useSyncExternalStore(subscribe, orderShortcut, () => "");
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.isComposing &&
        event.key.toLowerCase() === "k"
      ) {
        // Let an existing dialog keep keyboard focus.
        if (
          !open &&
          document.querySelector('[role="dialog"][data-state="open"]')
        )
          return;
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Find order"
          aria-keyshortcuts="Meta+K Control+K"
          className="size-9 gap-2 rounded-lg text-xs sm:mr-2 sm:w-auto sm:border sm:border-border/60 sm:bg-control-background sm:px-3 sm:hover:bg-control-hover lg:w-48 lg:justify-start"
        >
          <Search aria-hidden className="size-4" />
          <span className="hidden sm:inline">Find order</span>
          <kbd className="ml-auto hidden rounded border border-border/70 px-1.5 py-0.5 font-sans text-[11px] leading-none text-muted-foreground lg:inline">
            {shortcut}
          </kbd>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Find order</DialogTitle>
          <DialogDescription className="sr-only">
            Enter an order ID to open its details.
          </DialogDescription>
        </DialogHeader>
        <OrderLookup
          navigationScope={navigationScope}
          onNavigate={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
