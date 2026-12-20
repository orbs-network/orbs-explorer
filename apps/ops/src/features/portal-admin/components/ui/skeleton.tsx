import type { ComponentProps } from "react";
import { cn } from "@orbs/domain/utils/utils";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-lg bg-(--muted) motion-reduce:animate-none",
        className,
      )}
    />
  );
}
