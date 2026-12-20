import Link from "next/link";

export function AdminNavigation({ view }: { view: "dashboard" | "payments" }) {
  return (
    <nav
      aria-label="Partner Portal"
      className="flex flex-wrap gap-4 text-sm text-link [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a:hover]:underline [&_a[aria-current]]:font-semibold"
    >
      <Link href="/partner-portal">Partner Portal</Link>
      <Link
        href="/partner-portal/payments"
        aria-current={view === "payments" ? "page" : undefined}
      >
        Payment lookup
      </Link>
    </nav>
  );
}
