import type { ComponentType, ReactNode } from "react";
import { requirePortalUser, requireStaffUser } from "@/lib/auth";
import { StaffActions } from "./staff-actions";
import Link from "next/link";
import Image from "next/image";
import type { MiniappId } from "@/lib/miniapps";
import { MiniappSwitcher } from "./miniapp-switcher";
import { ViewNavigation, type MiniappNavigationProps } from "./view-navigation";
import { LOCAL_USER_ID } from "@/lib/local-auth";
import { AUTH_DISABLED_USER_ID } from "@/lib/auth-bypass";

export async function MiniappShell({
  app,
  navigation: Navigation = ViewNavigation,
  children,
}: {
  app?: MiniappId;
  navigation?: ComponentType<MiniappNavigationProps>;
  children: ReactNode;
}) {
  const user =
    app === "partner-portal"
      ? await requirePortalUser()
      : await requireStaffUser();
  return (
    <Navigation
      brand={
        <Link
          href="/"
          aria-label="Orbs Ops app menu"
          className="flex w-fit items-center gap-2 rounded text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Image src="/orbs/orbs-mark.svg" alt="" width={28} height={28} />
          <span className="hidden sm:inline">Orbs Ops</span>
        </Link>
      }
      actions={
        <>
          <StaffActions
            email={user.email}
            accessMode={
              user.id === AUTH_DISABLED_USER_ID
                ? "disabled"
                : user.id === LOCAL_USER_ID
                  ? "local"
                  : "google"
            }
          />
          {app && <MiniappSwitcher active={app} />}
        </>
      }
    >
      {children}
    </Navigation>
  );
}
