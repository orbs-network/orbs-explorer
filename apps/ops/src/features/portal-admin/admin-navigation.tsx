import Link from "next/link";
import { ChartNoAxesCombined, PanelsTopLeft, Wallet } from "lucide-react";
import { cn } from "@orbs/domain/utils/utils";

const tabs = [
  {
    key: "analytics",
    label: "Analytics",
    icon: ChartNoAxesCombined,
    href: "/partner-portal",
  },
  {
    key: "setups",
    label: "Partner setups",
    icon: PanelsTopLeft,
    href: "/partner-portal/setups",
  },
  {
    key: "payments",
    label: "Payment lookup",
    icon: Wallet,
    href: "/partner-portal/payments",
  },
] as const;

export function AdminNavigation({
  view,
}: {
  view: (typeof tabs)[number]["key"];
}) {
  return (
    <header className="min-w-0 max-sm:w-full">
      <h1 className="sr-only">Partner Portal</h1>
      <nav
        aria-label="Partner Portal"
        className="grid grid-cols-[0.8fr_1fr_1.1fr] gap-0.5 rounded-lg bg-card p-0.5 sm:inline-flex"
      >
        {tabs.map(({ key, label, href, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            aria-current={view === key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-1 text-center text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:px-3",
              view === key
                ? "bg-foreground text-background shadow-sm"
                : "text-muted-foreground hover:bg-control-hover hover:text-foreground",
            )}
          >
            <Icon aria-hidden className="hidden size-3.5 sm:block" />
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
