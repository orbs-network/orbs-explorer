import { Button } from "@orbs/ui/controls/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orbs/ui/controls/select";
import { ChartColumn, TrendingUp, ChartSpline } from "lucide-react";
import {
  analyticsRanges,
  selectableAnalyticsRanges,
  type AnalyticsRange,
} from "@/features/portal-admin/lib/analytics-range";

export type ChartType = "Bar" | "Line" | "Area";
const modes = [
  ["Bar", ChartColumn],
  ["Line", ChartSpline],
  ["Area", TrendingUp],
] as const;
const group =
  "inline-flex max-w-full items-center gap-0.5 rounded-[6px] border border-(--border) bg-(--background) p-0.5";
const control =
  "grid h-11 min-w-0 flex-1 cursor-pointer appearance-none place-items-center rounded-[4px] border-0 bg-transparent px-2 text-[11px] font-semibold whitespace-nowrap text-(--muted-foreground) transition-colors hover:bg-(--control-hover) hover:text-(--foreground) focus-visible:outline-2 focus-visible:outline-(--ring) aria-pressed:bg-(--secondary) aria-pressed:text-(--foreground) max-md:min-w-11 max-md:text-[13px] md:pointer-fine:h-7 motion-reduce:transition-none";

export function ChartStyles({
  title,
  value,
  onChange,
}: {
  title: string;
  value: ChartType;
  onChange: (type: ChartType) => void;
}) {
  return (
    <>
      <div className="md:hidden">
        <Select
          value={value}
          onValueChange={(key) => {
            const mode = modes.find(([type]) => type === key);
            if (mode) onChange(mode[0]);
          }}
        >
          <SelectTrigger aria-label={title + " chart type"}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {modes.map(([type]) => (
              <SelectItem value={type} key={type}>
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div
        role="group"
        aria-label={`${title} chart type`}
        className={group + " max-md:hidden"}
      >
        {modes.map(([type, Icon]) => (
          <Button
            variant="ghost"
            key={type}
            type="button"
            aria-label={`${type} chart`}
            title={`${type} chart`}
            aria-pressed={value === type}
            data-focus-style="outline"
            className={control}
            onClick={() => onChange(type)}
          >
            <Icon size={14} aria-hidden />
          </Button>
        ))}
      </div>
    </>
  );
}

export function ChartPeriods({
  title,
  range,
  onChange,
}: {
  title: string;
  range: AnalyticsRange;
  onChange: (range: AnalyticsRange) => void;
}) {
  return (
    <div
      role="group"
      aria-label={`${title} period`}
      className={group + " max-md:flex-1"}
    >
      {selectableAnalyticsRanges.map((key) => (
        <Button
          variant="ghost"
          key={key}
          type="button"
          title={analyticsRanges[key].label}
          aria-label={analyticsRanges[key].label}
          aria-pressed={range === key}
          data-focus-style="outline"
          className={control}
          onClick={() => onChange(key)}
        >
          {analyticsRanges[key].short}
        </Button>
      ))}
    </div>
  );
}
