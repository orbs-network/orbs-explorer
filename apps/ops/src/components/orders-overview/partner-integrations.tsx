import { Badge } from "@orbs/ui/controls/badge";
import { Button } from "@orbs/ui/controls/button";
import {
  PRODUCTS,
  PRODUCT_KEYS,
  type ScopedPartnerIntegration,
} from "@/lib/partner-integrations";
import type { SpotVersions } from "@/lib/twap-products";
import type {
  partnerActivitySummary,
  TradingAppRow,
} from "@/lib/trading-apps-table";

export function ProductFilters({
  active,
  rows,
  hubCount,
  allCount,
  onSelect,
}: {
  hubCount: number;
  allCount: number;
  active: string;
  rows: TradingAppRow[];
  onSelect: (product: string | undefined) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filter by product"
      className="grid w-full grid-cols-2 gap-1 rounded-lg bg-background/60 p-1 sm:flex sm:w-auto sm:flex-wrap"
    >
      {(["all", ...PRODUCT_KEYS] as const).map((item) => {
        const count =
          item === "liquidityHub"
            ? hubCount
            : item === "all"
              ? allCount
              : rows.filter((row) =>
                  row.integration?.products.includes(PRODUCTS[item]),
                ).length;
        return (
          <Button
            key={item}
            type="button"
            size="sm"
            variant={active === item ? "default" : "ghost"}
            className="group justify-between gap-2 px-2 text-xs aria-[pressed=false]:text-muted-foreground sm:justify-center sm:px-3 sm:text-sm"
            aria-pressed={active === item}
            onClick={() => onSelect(item === "all" ? undefined : item)}
          >
            {item === "all" ? "All partners" : PRODUCTS[item]}
            <span className="min-w-5 rounded-md bg-foreground/5 px-1.5 text-xs leading-5 tabular-nums group-aria-pressed:bg-action-foreground/15">
              {count}
            </span>
          </Button>
        );
      })}
    </div>
  );
}

function VersionTag({ children }: { children: string }) {
  return (
    <Badge variant="secondary" className="px-1.5 py-0 text-[11px] tabular-nums">
      {children}
    </Badge>
  );
}

function SpotVersion({
  report,
  shared = false,
}: {
  report?: SpotVersions;
  shared?: boolean;
}) {
  const version = report?.spotReact
    ? `spot-react ${report.spotReact}`
    : report?.spotUi
      ? `spot-ui ${report.spotUi}`
      : report?.twapUi
        ? `twap-ui ${report.twapUi}`
        : undefined;
  if (!version) return null;
  return (
    <>
      {shared && <span className="text-muted-foreground">Partner-wide</span>}
      <VersionTag>{version}</VersionTag>
    </>
  );
}

export function PartnerProducts({
  partner,
  entries,
}: {
  partner: ScopedPartnerIntegration;
  entries: ReturnType<typeof partnerActivitySummary>["entries"];
}) {
  const versions = partner.versions;
  const split =
    entries.filter((entry) => entry.product === PRODUCTS.spot).length > 1;
  return (
    <div className="w-max space-y-1 whitespace-nowrap text-xs leading-5">
      {entries.map(({ product, label, source }) => (
        <div key={label} className="flex items-center gap-2">
          <div className="font-medium">{label}</div>
          {product === PRODUCTS.spot && (
            <SpotVersion
              report={versions?.[source] ?? (split ? undefined : versions)}
            />
          )}
          {product === PRODUCTS.twap && versions?.twap && (
            <VersionTag>{`TWAP v${versions.twap}`}</VersionTag>
          )}
        </div>
      ))}
      {split && !versions?.orders && !versions?.swap && (
        <div className="flex items-center gap-2">
          <SpotVersion report={versions} shared />
        </div>
      )}
      {!partner.products.includes(PRODUCTS.spot) &&
      !partner.products.includes(PRODUCTS.twap) &&
      partner.features?.length ? (
        <div title="Features observed in partner UI logs">
          {partner.features
            .map((feature) => (feature === "Spot Swap" ? "Swap" : feature))
            .join(" · ")}
        </div>
      ) : null}
    </div>
  );
}
