"use client";
import { ChartPlot } from "@/components/charts/chart-plot";
import { useChartTheme } from "@/components/charts/chart-theme";
import { ChartFrame } from "@/components/charts/chart-frame";
import type { Daily } from "@/lib/partner-portal-analytics";

export function PaymentChart({ days }: { days: Daily[] }) {
  const theme = useChartTheme();
  const series = [
    ["Requested", "paymentRequests", theme.primary],
    ["Succeeded", "paymentSuccess", theme.outcomes.completed],
    ["Failed", "paymentFailures", theme.outcomes.failed],
    ["Rejected / cancelled", "paymentRejections", theme.outcomes.cancelled],
  ] as const;
  return (
    <ChartFrame
      title="Payment activity"
      description="Daily transfer events in UTC. A successful Spot transfer records a broadcast. Confirmed transactions are counted separately."
    >
      <ChartPlot
        height={215}
        label="Daily payment requests, successful operations, failures and rejections"
        option={{
          legend: { bottom: 0, textStyle: { color: theme.muted } },
          tooltip: { trigger: "axis", renderMode: "richText" },
          grid: { left: 8, right: 8, top: 10, bottom: 42, containLabel: true },
          xAxis: {
            type: "category",
            data: days.map((d) =>
              new Date(d.key).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                timeZone: "UTC",
              }),
            ),
            axisLabel: { color: theme.muted, hideOverlap: true },
          },
          yAxis: {
            type: "value",
            minInterval: 1,
            axisLabel: { color: theme.muted },
            splitLine: { lineStyle: { color: theme.grid } },
          },
          series: series.map(([name, key, color]) => ({
            name,
            type: "bar",
            barMaxWidth: 20,
            itemStyle: { color, borderRadius: [3, 3, 0, 0] },
            data: days.map((d) => d[key].doc_count),
          })),
        }}
      />
    </ChartFrame>
  );
}
