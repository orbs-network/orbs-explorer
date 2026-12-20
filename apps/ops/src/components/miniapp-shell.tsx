import type { ComponentType, ReactNode } from "react";
import { requireStaffUser } from "@/lib/auth";
import { StaffActions } from "./staff-actions";
import Link from "next/link";
import Image from "next/image";
import type { MiniappId } from "@/lib/miniapps";
import { MiniappSwitcher } from "./miniapp-switcher";
import { ViewNavigation, type MiniappNavigationProps } from "./view-navigation";

export async function MiniappShell({
  app,
  navigation: Navigation = ViewNavigation,
  children,
}: {
  app?: MiniappId;
  navigation?: ComponentType<MiniappNavigationProps>;
  children: ReactNode;
}) {
  const user = await requireStaffUser();
  return (
    <Navigation
      brand={
        <div className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/"
            aria-label="Orbs Ops app menu"
            className="flex shrink-0 items-center gap-2 rounded text-base font-semibold tracking-tight focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Image src="/orbs/orbs-mark.svg" alt="" width={28} height={28} />
            <span className="hidden sm:inline">Orbs Ops</span>
          </Link>
          {app && <MiniappSwitcher active={app} />}
        </div>
      }
      actions={<StaffActions email={user.email} />}
    >
      {children}
    </Navigation>
  );
}
