"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@orbs/ui/controls/button";

export function StaffActions({
  email,
  accessMode,
}: {
  email: string;
  accessMode: "google" | "local" | "disabled";
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const [error, setError] = useState("");
  return (
    <>
      {accessMode === "google" && (
        <span className="hidden max-w-40 truncate text-xs text-muted-foreground xl:inline">
          {email}
        </span>
      )}
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label="Toggle theme"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      >
        <Sun aria-hidden className="size-4 dark:hidden" />
        <Moon aria-hidden className="hidden size-4 dark:block" />
      </Button>
      {accessMode === "google" && (
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              const response = await fetch("/api/auth/session", {
                method: "DELETE",
              });
              if (!response.ok) throw new Error();
              window.location.assign("/login");
            } catch {
              setError("Sign-out failed. Try again.");
            }
          }}
        >
          Sign out
        </Button>
      )}
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </>
  );
}
