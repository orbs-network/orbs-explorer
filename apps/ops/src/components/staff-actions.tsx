"use client";

import { staffLoginHref } from "@/lib/login-path";
import { useStaffSession } from "@/hooks/use-staff-session";
import { useTheme } from "next-themes";
import { LogOut, Moon, Sun } from "lucide-react";
import { Button } from "@orbs/ui/controls/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
} from "@orbs/ui/controls/dropdown-menu";

export function StaffActions({ email }: { email: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const {
    submit: signOut,
    pending,
    error,
  } = useStaffSession("DELETE", () => {
    const { pathname, search } = window.location;
    window.location.assign(staffLoginHref(pathname + search));
  });
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        title="Toggle theme"
        aria-label="Toggle theme"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      >
        <Sun aria-hidden className="size-4 dark:hidden" />
        <Moon aria-hidden className="hidden size-4 dark:block" />
      </Button>
      <span
        aria-hidden
        className="mx-2 hidden h-5 w-px bg-border/70 sm:block"
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Account menu for ${email}`}
            title={email}
            className="ml-1 size-8 rounded-full bg-link/15 text-sm font-semibold uppercase text-link ring-1 ring-inset ring-link/25 hover:bg-link/25 hover:text-link data-[state=open]:bg-link/25"
          >
            {email.charAt(0)}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={10}
          className="w-60 rounded-xl p-1.5"
        >
          <DropdownMenuLabel className="break-all px-3 py-2 text-xs font-medium text-muted-foreground">
            {email}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pending}
            className="cursor-pointer gap-2 rounded-lg px-3 py-2"
            onSelect={(event) => {
              event.preventDefault();
              signOut();
            }}
          >
            <LogOut aria-hidden className="size-4" />
            {pending ? "Signing out…" : "Sign out"}
          </DropdownMenuItem>
          {error && (
            <p role="alert" className="px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
