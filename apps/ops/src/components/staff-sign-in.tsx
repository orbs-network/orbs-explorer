"use client";

import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import { useState } from "react";
import { InlineSkeleton } from "./loading-skeletons";

export function StaffSignIn({
  clientId,
  domain,
  returnTo = "/",
}: {
  clientId: string;
  domain: string;
  returnTo?: string;
}) {
  // Google calls this option `hd`; the installed wrapper still types its legacy name.
  const workspaceHint = { hd: domain };
  const [error, setError] = useState("");
  function rememberDestination() {
    const value = encodeURIComponent(returnTo);
    document.cookie =
      "ops_return=" +
      (value.length <= 3500 ? value : "%2F") +
      "; Path=/; Max-Age=600; SameSite=None; Secure";
  }
  const [scriptReady, setScriptReady] = useState(false);
  return (
    <GoogleOAuthProvider
      clientId={clientId}
      onScriptLoadSuccess={() => setScriptReady(true)}
      onScriptLoadError={() =>
        setError(
          "Google sign-in could not load. Check your connection and reload.",
        )
      }
    >
      <div
        className="flex flex-col items-center gap-4"
        aria-busy={!scriptReady && !error}
      >
        <div className="relative flex min-h-10 min-w-60 items-center justify-center">
          {!scriptReady && !error && (
            <div className="absolute inset-0">
              <InlineSkeleton label="Loading sign-in" className="h-10 w-60" />
            </div>
          )}
          {scriptReady && (
            <GoogleLogin
              {...workspaceHint}
              ux_mode="redirect"
              login_uri={window.location.origin}
              click_listener={rememberDestination}
              onSuccess={() =>
                setError("Google did not redirect. Reload and try again.")
              }
              onError={() => setError("Google sign-in failed. Try again.")}
              auto_select={false}
            />
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </GoogleOAuthProvider>
  );
}
