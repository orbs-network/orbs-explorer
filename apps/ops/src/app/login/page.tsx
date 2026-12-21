import { redirect } from "next/navigation";
import { isPortalPath, staffReturnPath } from "@/lib/login-path";
import { getPortalUser, getStaffUser } from "@/lib/auth";
import {
  getGoogleClientId,
  getStaffDomain,
  isAuthConfigured,
} from "@/lib/auth-config";
import { StaffSignIn } from "@/components/staff-sign-in";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[]; error?: string }>;
}) {
  const { returnTo, error } = await searchParams;
  const destination = staffReturnPath(returnTo);
  const portal = isPortalPath(destination);
  if (await (portal ? getPortalUser() : getStaffUser())) redirect(destination);
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="grid min-h-dvh place-items-center px-5 py-12"
    >
      <div className="w-full max-w-sm space-y-7 rounded-xl bg-card p-7 text-center shadow-panel">
        <div className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-widest text-primary">
            Orbs · Internal
          </p>
          <h1 className="text-2xl font-semibold">Orbs Ops</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Sign in with your @{getStaffDomain()} Google account to access the
            operations miniapps.
          </p>
        </div>
        {error === "google" && (
          <p role="alert" className="text-sm text-destructive">
            Sign-in failed. Allow cookies and try again with your @
            {getStaffDomain()} Google account.
          </p>
        )}
        {isAuthConfigured() ? (
          <StaffSignIn
            clientId={getGoogleClientId()}
            domain={getStaffDomain()}
            returnTo={destination}
          />
        ) : (
          <p
            role="status"
            className="text-sm leading-relaxed text-muted-foreground"
          >
            Staff sign-in is not configured. Contact the dashboard
            administrator.
          </p>
        )}
      </div>
    </main>
  );
}
