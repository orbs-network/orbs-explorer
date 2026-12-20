"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orbs/ui/controls/select";
import { ChartPlot } from "@/components/charts/chart-plot";
import { useChartTheme } from "@/components/charts/chart-theme";
import type { SnapshotHistory } from "@/lib/perps-snapshots";

const utcHour = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
const shortUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
});
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function ExposureHistory({
  hours,
  history,
  lanes,
}: {
  hours: number[];
  history: SnapshotHistory["history"];
  lanes: { key: string; label: string }[];
}) {
  const [selection, setSelection] = useState(lanes[0].key);
  const { key: lane, label } =
    lanes.find((entry) => entry.key === selection) ?? lanes[0];
  const points = history[lane].map((value) =>
    value === null ? null : value / 1_000_000,
  );
  const theme = useChartTheme();
  return (
    <section className="min-w-0 rounded-xl bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Open interest · {label}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Last report per UTC hour · First and last hours may be partial
          </p>
        </div>
        <Select value={lane} onValueChange={setSelection}>
          <SelectTrigger
            aria-label="Partner and chain for open interest history"
            className="max-w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {lanes.map(({ key, label }) => (
              <SelectItem value={key} key={key}>
                {label} ({key})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {points.some((value) => value !== null) ? (
        <ChartPlot
          label={`Hourly gross open interest for ${lane} in USD`}
          height={226}
          option={{
            color: [theme.primary],
            grid: { left: 56, right: 12, top: 25, bottom: 30 },
            tooltip: {
              trigger: "axis",
              padding: 10,
              valueFormatter: (value) =>
                typeof value === "number" ? usd.format(value) : "No report",
            },
            xAxis: {
              type: "category",
              data: hours.map((hour) => utcHour.format(hour)),
              axisLabel: { color: theme.muted, hideOverlap: true },
              axisTick: { show: false },
              axisLine: { lineStyle: { color: theme.border } },
            },
            yAxis: {
              type: "value",
              axisLabel: {
                color: theme.muted,
                formatter: (v: number) => shortUsd.format(v),
              },
              splitLine: { lineStyle: { color: theme.grid } },
            },
            series: [
              {
                name: "Gross open interest",
                type: "line",
                data: points.map((value) => value ?? "-"),
                symbolSize: 5,
                areaStyle: { opacity: 0.09 },
              },
            ],
          }}
        />
      ) : (
        <p className="py-16 text-sm text-muted-foreground">
          No open interest reported for this pair.
        </p>
      )}
      <details className="text-sm text-muted-foreground">
        <summary className="w-fit cursor-pointer">Hourly values</summary>
        <dl className="mt-2 grid max-h-40 sm:grid-cols-2 gap-x-6 overflow-y-auto">
          {hours.map((hour, i) => (
            <div
              key={hour}
              className="flex flex-wrap justify-between gap-1 border-t py-1"
            >
              <dt>
                {new Date(hour).toISOString().slice(5, 16).replace("T", " ")}
              </dt>
              <dd>
                {points[i] === null ? "No report" : usd.format(points[i])}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
