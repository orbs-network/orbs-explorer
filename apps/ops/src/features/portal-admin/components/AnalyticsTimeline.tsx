import { QueryRefreshButton } from "./QueryRefreshButton";
import {
  Table,
  TableCaption,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
} from "@orbs/ui/controls/table";
import { ChartHelp } from "./ChartHelp";
import { useCallback, useState, type ReactNode } from "react";
import type { ChartType } from "./AnalyticsChartTools";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FullscreenChart } from "./FullscreenChart";
import { analyticsPanel, analyticsValue } from "./AnalyticsPanels";
import { cn } from "@orbs/domain/utils/utils";

const shortDate = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const hour = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});
const dayLabel = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeZone: "UTC",
});
const hourLabel = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const usd = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});
const shortUsd = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const usdc = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const integer = new Intl.NumberFormat();

export function TimelineBody({
  title,
  total,
  points,
  hourly,
  unit,
  emptyMessage,
  summary,
  size = "standard",
  type = "Bar",
}: {
  title: string;
  total: ReactNode;
  points: { timestamp: number; value: number | null }[];
  hourly: boolean;
  unit: "USDC" | "USD" | "count" | "orders";
  emptyMessage?: string;
  summary?: ReactNode;
  size?: "lead" | "compact" | "standard";
  type?: ChartType;
}) {
  const height = size === "compact" ? 126 : size === "lead" ? 298 : 215;

  const [motion, setMotion] = useState({ type, active: false });
  if (motion.type !== type) setMotion({ type, active: true });

  const finishMotion = useCallback(() => {
    setMotion((current) =>
      current.type === type && current.active
        ? { type, active: false }
        : current,
    );
  }, [type]);
  const seriesMotion = {
    isAnimationActive: motion.active ? ("auto" as const) : false,
    animationBegin: 0,
    animationDuration: 250,
    animationEasing: "ease-out" as const,
    onAnimationEnd: finishMotion,
  };

  const axisDate = hourly ? hour : shortDate;
  const fullDate = hourly ? hourLabel : dayLabel;
  const format = unit === "USD" ? usd : unit === "USDC" ? usdc : integer;
  const axisFormat = unit === "USD" ? shortUsd : integer;
  // A lone snapshot between gaps has no connecting line to draw.
  const hasIsolatedPoint = points.some(
    (point, i) =>
      point.value !== null &&
      points[i - 1]?.value == null &&
      points[i + 1]?.value == null,
  );
  const dot = hasIsolatedPoint ? { r: 2, fill: "var(--chart-2)" } : false;
  const period = hourly ? "Hourly" : "Daily";
  return (
    <>
      <p className={analyticsValue}>{total}</p>
      {summary && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] tabular-nums text-(--muted-foreground)">
          {summary}
        </div>
      )}
      {emptyMessage ? (
        <p
          role="status"
          className="grid min-h-36 place-items-center text-center text-sm text-(--muted-foreground)"
        >
          {emptyMessage}
        </p>
      ) : (
        <div
          className="relative mt-4 min-w-0 flex-1"
          style={{ minHeight: height }}
        >
          <div className="absolute inset-0">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 480, height }}
            >
              <ComposedChart
                accessibilityLayer
                data={points}
                margin={{ top: 8, right: 8, bottom: 0, left: 4 }}
                barCategoryGap="12%"
              >
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="timestamp"
                  axisLine={false}
                  tickLine={false}
                  tickMargin={12}
                  minTickGap={32}
                  interval="preserveStartEnd"
                  tickFormatter={(value) => axisDate.format(Number(value))}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <YAxis
                  domain={[(min: number) => Math.min(0, min), "auto"]}
                  allowDecimals={unit === "USD" || unit === "USDC"}
                  axisLine={false}
                  tickLine={false}
                  width="auto"
                  tickCount={4}
                  tickFormatter={(value) => axisFormat.format(value)}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <Tooltip
                  labelFormatter={(value) =>
                    `${fullDate.format(Number(value))} · UTC`
                  }
                  formatter={(value) => [format.format(Number(value)), title]}
                  cursor={
                    type === "Bar"
                      ? { fill: "var(--accent)" }
                      : {
                          stroke: "var(--muted-foreground)",
                          strokeDasharray: "3 3",
                        }
                  }
                  contentStyle={{
                    background: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    color: "var(--foreground)",
                    fontSize: 13,
                  }}
                  itemStyle={{ color: "var(--foreground)" }}
                />
                {type === "Bar" && (
                  <Bar
                    dataKey="value"
                    fill="var(--chart-2)"
                    maxBarSize={40}
                    radius={[6, 6, 0, 0]}
                    {...seriesMotion}
                  />
                )}
                {type === "Line" && (
                  <Line
                    type="monotoneX"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dataKey="value"
                    stroke="var(--chart-2)"
                    strokeWidth={2}
                    dot={dot}
                    {...seriesMotion}
                  />
                )}
                {type === "Area" && (
                  <Area
                    type="monotoneX"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    dataKey="value"
                    stroke="var(--chart-2)"
                    strokeWidth={2}
                    fill="var(--chart-2)"
                    fillOpacity={0.18}
                    dot={dot}
                    {...seriesMotion}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="sr-only top-0 left-0">
            <Table>
              <TableCaption>
                {period} {title.toLowerCase()}, UTC
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Date</TableHead>
                  <TableHead scope="col">{title}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {points.map((point) => (
                  <TableRow key={point.timestamp}>
                    <TableHead scope="row">
                      {fullDate.format(point.timestamp)}
                    </TableHead>
                    <TableCell>
                      {point.value == null
                        ? "Unavailable"
                        : format.format(point.value)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </>
  );
}

export function AnalyticsTimeline({
  initialType = "Bar",
  refreshScope,
  ...props
}: Parameters<typeof TimelineBody>[0] & {
  initialType?: ChartType;
  refreshScope: readonly unknown[];
}) {
  const body = <TimelineBody {...props} type={initialType} />;
  const refresh = (
    <QueryRefreshButton
      scope={refreshScope}
      label={`Refresh ${props.title.toLowerCase()}`}
    />
  );
  return (
    <section
      aria-label={props.title}
      className={cn(analyticsPanel, "flex flex-col")}
    >
      <header className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center">
          <h3 className="text-sm text-(--muted-foreground)">{props.title}</h3>
          <ChartHelp title={props.title} />
        </div>
        <div className="flex items-center gap-1">
          {refresh}
          <FullscreenChart title={props.title} controls={refresh}>
            {body}
          </FullscreenChart>
        </div>
      </header>
      {body}
    </section>
  );
}
