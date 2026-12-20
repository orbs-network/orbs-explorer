"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orbs/ui/controls/tabs";
import { PRODUCTS } from "@/lib/partner-integrations";
import {
  partnerSectionHref,
  type PartnerSection,
} from "@/lib/partner-navigation";

export function PartnerViewTabs({
  partnerId,
  search,
  section,
  products,
  controls,
  children,
}: {
  partnerId: string;
  search: string;
  section: PartnerSection;
  products: (keyof typeof PRODUCTS)[];
  controls: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const tabs: PartnerSection[] = ["overview", ...products];
  return (
    <Tabs
      value={section}
      activationMode="manual"
      onValueChange={(value) => {
        const next = tabs.find((tab) => tab === value);
        if (next)
          router.push(partnerSectionHref(partnerId, search, next), {
            scroll: false,
          });
      }}
      className="min-w-0 gap-3"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <TabsList
          aria-label="Partner sections"
          className="h-auto min-h-11 max-w-full flex-wrap gap-x-4 rounded-none bg-transparent p-0 sm:gap-x-7"
        >
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab}
              value={tab}
              className="relative min-h-11 flex-none rounded-none border-0 bg-transparent px-0 py-2 text-sm font-medium text-muted-foreground shadow-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent hover:text-foreground focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none data-[state=active]:after:bg-primary motion-reduce:transition-none dark:hover:text-foreground dark:data-[state=active]:bg-transparent"
            >
              {tab === "overview" ? "Overview" : PRODUCTS[tab]}
            </TabsTrigger>
          ))}
        </TabsList>
        {controls && <div className="min-w-0 max-w-full">{controls}</div>}
      </div>
      <TabsContent
        value={section}
        className="min-w-0 space-y-4 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {children}
      </TabsContent>
    </Tabs>
  );
}
