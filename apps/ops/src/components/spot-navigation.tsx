"use client";

import { useParams, usePathname, useSearchParams } from "next/navigation";
import type { MiniappNavigationProps } from "./view-navigation";
import { globalScopeHref } from "@/lib/partner-navigation";
import { ViewNavigation } from "./view-navigation";
import { QuickOrderSearch } from "./investigation/quick-order-search";
import { MetricDefinitions } from "./metric-definitions";
import { ConsolidatedView } from "./consolidated-view";

const groups = [
  {
    label: "Overview",
    links: [
      {
        href: "/spot",
        label: "Overview",
      },
    ],
  },
  {
    label: "Orders",
    links: [
      {
        href: "/orders",
        label: "All orders",
      },
    ],
  },
  {
    label: "Analytics",
    links: [
      {
        href: "/charts",
        label: "Activity",
        description:
          "See when orders arrive and how activity changes over time.",
      },
      {
        href: "/markets",
        label: "Tokens & pairs",
        description:
          "Explore which tokens are traded and the most popular swap pairs.",
      },
      {
        href: "/performance",
        label: "Order outcomes",
        description:
          "Compare order outcomes and sizes across apps and networks.",
      },
    ],
  },
];
export function SpotNavigation({
  brand,
  actions,
  children,
}: MiniappNavigationProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { partnerId } = useParams<{ partnerId?: string }>();
  const scopedHref = (href: string) =>
    globalScopeHref(href, searchParams.toString(), partnerId);
  return (
    <ViewNavigation
      brand={brand}
      actions={
        <>
          <QuickOrderSearch key={pathname} />
          <MetricDefinitions />
          {actions}
        </>
      }
      label="Spot navigation"
      sections={groups.map((group) => ({
        label: group.label,
        active:
          group.links.some(
            (item) =>
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(`${item.href}/`)),
          ) ||
          (group.label === "Overview" && Boolean(partnerId)),
        items: group.links.map((item) => ({
          ...item,
          current:
            pathname === item.href
              ? ("page" as const)
              : item.href !== "/" && pathname.startsWith(`${item.href}/`)
                ? ("true" as const)
                : undefined,
          href: scopedHref(item.href),
        })),
      }))}
    >
      <ConsolidatedView>{children}</ConsolidatedView>
    </ViewNavigation>
  );
}
