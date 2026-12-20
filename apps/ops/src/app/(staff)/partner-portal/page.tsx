import { requirePortalUser } from "@/lib/auth";
import { AdminNavigation } from "@/features/portal-admin/admin-navigation";
import Link from "next/link";
import { cacheSignal, Suspense } from "react";
import { Button } from "@orbs/ui/controls/button";
import { ViewTabs } from "@/components/view-tabs";
import { Page } from "@/components/page";
import { AnalyticsSkeleton } from "@/components/loading-skeletons";
import {
  Panel,
  EmptyState,
  MetricGrid,
  Metric,
} from "@/components/operations/primitives";
import { PortalFilterBar } from "@/components/partner-portal/portal-filters";
import { PortalTable } from "@/components/partner-portal/portal-table";
import {
  PaymentChart,
  SetupSubmissionsChart,
} from "@/components/partner-portal/portal-daily-charts";
import { PortalEvents } from "@/components/partner-portal/portal-events";
import { getPortalAnalytics } from "@/lib/partner-portal-analytics";
import {
  portalHref,
  portalFilters,
  type PortalFilters,
} from "@/lib/portal-filters";

export const metadata = { title: "Partner Portal dashboard | Orbs Ops" };
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
async function Analytics({ filters }: { filters: PortalFilters }) {
  let data;
  try {
    data = await getPortalAnalytics(filters, cacheSignal() ?? undefined);
  } catch {
    return (
      <Panel title="Portal analytics are unavailable">
        <div role="alert" className="flex items-center gap-4 text-sm">
          The event search could not finish.
          <Button asChild size="sm" variant="outline">
            <a href={portalHref(filters, { page: filters.page })}>Try again</a>
          </Button>
        </div>
      </Panel>
    );
  }
  if (!data.total)
    return (
      <EmptyState
        title="No matching portal events"
        description="Try a longer period, a shorter search prefix, or reset the filters."
      />
    );
  const products = [
    { key: "spot", name: "Spot deployment fee", action: "spot-fee-transfer" },
    { key: "perps", name: "Perps deposit", action: "trading-deposit" },
  ].filter((p) => filters.product === "all" || filters.product === p.key);
  return (
    <>
      <MetricGrid>
        <Metric
          label="Portal visits"
          value={number.format(data.visits.doc_count)}
          note="Document loads, including reloads"
        />
        <Metric
          label="Active wallets"
          value={number.format(data.wallets.value)}
          note="Estimated distinct recorded wallet addresses"
        />
        <Metric
          label="Successful submissions"
          value={number.format(data.successes.doc_count)}
          note={
            number.format(data.attempts.doc_count) +
            " submission requests in this period"
          }
        />
        <Metric
          label="Failure events"
          value={number.format(data.failures.doc_count)}
          note="Excludes rejected or cancelled wallet prompts"
          tone={data.failures.doc_count ? "danger" : "default"}
        />
      </MetricGrid>
      <section className="rounded-xl border bg-card p-4 text-sm">
        <h2 className="font-semibold">
          Setup sessions · {filters.days} UTC{" "}
          {filters.days === "1" ? "day" : "days"} through{" "}
          {new Date(data.end).toISOString().slice(0, 16).replace("T", " ")} UTC
        </h2>
        {data.funnel === undefined ? (
          <p>
            Clear event and product filters to see the full session funnel for
            this period.
          </p>
        ) : !data.funnel ? (
          <p>Session counts unavailable.</p>
        ) : (
          <>
            <ol className="my-3 grid gap-3 sm:grid-cols-3">
              {(
                [
                  ["Visited", data.funnel.visits],
                  ["Requested submission", data.funnel.attempts],
                  ["Submitted successfully", data.funnel.successes],
                ] as const
              ).map(([label, count], index) => (
                <li key={label}>
                  <span className="text-muted-foreground">{label}</span>
                  <div className="text-lg font-semibold tabular-nums">
                    {count.toLocaleString()}{" "}
                    {index > 0 && (
                      <span className="text-sm font-normal">
                        {data.funnel?.visits
                          ? ((100 * count) / data.funnel.visits).toFixed(1) +
                            "% of visits"
                          : "— no visit denominator"}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <p className="text-muted-foreground">
              Each session ID counts once per stage, in order. Reloads start new
              sessions. Only visits and subsequent steps with a session ID and
              step number in this window count. Failure events above can repeat
              across actions.
            </p>
          </>
        )}
      </section>
      <ViewTabs
        label="Portal analytics views"
        param="view"
        tabs={[
          {
            value: "payments",
            label: "Payments",
            content: (
              <>
                <Panel
                  title="Deposits & deployment fees"
                  description="Requests, successes and failures count transfer operation events. Confirmations count distinct transaction hashes per chain observed in this period, including recovered payments."
                >
                  <PortalTable
                    label="Payment outcomes"
                    columns={[
                      "Payment",
                      "Requested",
                      "Succeeded",
                      "Failed",
                      "Rejected / cancelled",
                      "Confirmed transactions",
                      "Recorded USDC",
                    ]}
                    rows={products.map((p) => {
                      const confirmed = data.confirmed[p.key];
                      const outcomes = [
                        "request",
                        "success",
                        "failed",
                        "rejected",
                      ].map((outcome) => {
                        const count =
                          data.payments.buckets[p.action + "-" + outcome]
                            .doc_count;
                        return count ? (
                          <Link
                            className="text-primary hover:underline"
                            href={portalHref(filters, {
                              event:
                                p.action +
                                "-" +
                                (outcome === "rejected" ? "failed" : outcome),
                              outcome,
                              view: "events",
                            })}
                            aria-label={p.name + " " + outcome + " events"}
                          >
                            {number.format(count)}
                          </Link>
                        ) : (
                          0
                        );
                      });
                      return {
                        key: p.key,
                        cells: [
                          p.name,
                          ...outcomes,
                          confirmed.transactions,
                          confirmed.withAmount
                            ? number.format(confirmed.usdc)
                            : confirmed.transactions
                              ? "Unreported"
                              : "0",
                        ],
                      };
                    })}
                  />
                  <p className="mt-3 text-xs text-muted-foreground">
                    Spot success means the fee was broadcast. Confirmed totals
                    include recovered payments. USDC includes only confirmations
                    with a recorded amount.
                  </p>
                </Panel>
                <PaymentChart days={data.daily.buckets} />
              </>
            ),
          },
          {
            value: "activity",
            label: "Portal activity",
            content: (
              <>
                <SetupSubmissionsChart days={data.daily.buckets} />
                <div className="grid gap-4 lg:grid-cols-2">
                  {[
                    {
                      title: "Failure reasons",
                      rows: data.failures.reasons.buckets,
                      first: "Recorded reason",
                      empty: "No failure reasons reported.",
                    },
                    {
                      title: "Failed actions",
                      rows: data.failures.events.buckets,
                      first: "Event",
                      empty: "No failed actions recorded.",
                    },
                  ].map((group) => (
                    <Panel key={group.title} title={group.title}>
                      <PortalTable
                        label={group.title}
                        columns={[group.first, "Events"]}
                        empty={group.empty}
                        rows={group.rows.map((row) => ({
                          key: row.key,
                          cells: [
                            group.first === "Event" ? (
                              <Link
                                className="text-primary hover:underline"
                                href={portalHref(filters, {
                                  event: row.key,
                                  outcome: "failed",
                                  view: "events",
                                })}
                              >
                                {row.key}
                              </Link>
                            ) : (
                              row.key
                            ),
                            number.format(row.doc_count),
                          ],
                        }))}
                      />
                    </Panel>
                  ))}
                </div>
                <Panel
                  title="Daily portal activity"
                  description="Visit, submission and transfer event counts by UTC date."
                >
                  <div className="max-h-80 overflow-auto">
                    <PortalTable
                      label="Daily portal activity"
                      columns={[
                        "Date (UTC)",
                        "Visits",
                        "Submission requests",
                        "Submissions succeeded",
                        "Payment requests",
                        "Payments succeeded",
                        "Payments failed",
                        "Payments rejected / cancelled",
                      ]}
                      rows={data.daily.buckets
                        .slice()
                        .reverse()
                        .map((d) => ({
                          key: String(d.key),
                          cells: [
                            new Date(d.key).toISOString().slice(0, 10),
                            d.visits.doc_count,
                            d.attempts.doc_count,
                            d.successes.doc_count,
                            d.paymentRequests.doc_count,
                            d.paymentSuccess.doc_count,
                            d.paymentFailures.doc_count,
                            d.paymentRejections.doc_count,
                          ],
                        }))}
                    />
                  </div>
                </Panel>
              </>
            ),
          },
          {
            value: "events",
            label: "Event explorer",
            content: <PortalEvents data={data} filters={filters} />,
          },
        ]}
      />
    </>
  );
}
export default async function PartnerPortalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePortalUser();
  const filters = portalFilters(await searchParams);
  const key = portalHref(filters, { page: filters.page });
  return (
    <Page className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AdminNavigation view="analytics" />
        <PortalFilterBar filters={filters} />
      </div>
      <Suspense
        key={key}
        fallback={<AnalyticsSkeleton label="Loading portal analytics" />}
      >
        <Analytics filters={filters} />
      </Suspense>
    </Page>
  );
}
