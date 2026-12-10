import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MiniappShell } from "@/components/miniapp-shell";
import { Page } from "@/components/page";
import { miniapps } from "@/lib/miniapps";

export default function AppMenu() {
  return (
    <MiniappShell>
      <Page className="max-w-4xl py-10 sm:py-16">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">
          Choose an app
        </h1>
        <nav aria-label="Operations apps" className="grid gap-4 sm:grid-cols-2">
          {Object.values(miniapps).map((app) => (
            <Link
              key={app.home}
              href={app.home}
              prefetch={false}
              className="group rounded-xl border border-border bg-card p-6 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="text-lg font-semibold">{app.name}</span>
                <ArrowRight
                  aria-hidden
                  className="size-4 text-muted-foreground group-hover:text-primary"
                />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {app.description}
              </p>
            </Link>
          ))}
        </nav>
      </Page>
    </MiniappShell>
  );
}
