import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";

export function PartnerSummary({
  title,
  website,
  action,
  aside,
  children,
}: {
  title: string;
  website?: string;
  action?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Partner summary"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex items-center justify-between gap-4 border-b border-border/70 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {website && (
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              title={website}
              className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-sm text-xs text-link hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="truncate">{new URL(website).host}</span>
              <ExternalLink aria-hidden className="size-3 shrink-0" />
            </a>
          )}
        </div>
        {action}
      </div>
      <div
        className={
          aside ? "grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : undefined
        }
      >
        <div className="space-y-4 px-4 py-4 sm:px-6">{children}</div>
        {aside}
      </div>
    </section>
  );
}
