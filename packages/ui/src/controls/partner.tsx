import React from "react";
import { cn } from "@orbs/domain/utils";

type PartnerData = {
  name?: string;
};

type PartnerProps = {
  id?: string;
  data?: PartnerData;
  variant?: "default" | "compact" | "with-subtitle";
  subtitle?: string;
  className?: string;
};

export function Partner({
  id,
  data,
  variant = "default",
  subtitle,
  className,
}: PartnerProps) {
  const partner = data ?? (id ? { name: id } : undefined);

  if (!partner) return null;

  if (variant === "compact") {
    return (
      <div className={cn("flex flex-row gap-1.5 items-center", className)}>
        <span className="text-sm text-foreground">{partner.name}</span>
      </div>
    );
  }

  if (variant === "with-subtitle") {
    return (
      <div className={cn("flex flex-row gap-2 items-center", className)}>
        <div className="flex flex-col">
          <span className="text-sm font-medium text-foreground">
            {partner.name || "Unknown"}
          </span>
          {subtitle && (
            <span className="text-xs text-muted-foreground">{subtitle}</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-row gap-2 items-center px-2 py-1 bg-muted/50 rounded-md",
        className,
      )}
    >
      <span className="text-sm font-medium text-foreground">
        {partner.name}
      </span>
    </div>
  );
}
