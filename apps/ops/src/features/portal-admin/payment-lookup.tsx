"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LoaderCircle, RefreshCw, Search } from "lucide-react";
import { isAddress, zeroAddress } from "viem";
import { Button } from "@orbs/ui/controls/button";
import { Input } from "@orbs/ui/controls/input";
import { InlineSkeleton } from "@/components/loading-skeletons";
import { PaymentReference, PaymentResult } from "./payment-result";
import {
  checkPayments,
  WorkspaceError,
} from "./features/admin/workspace-request";

function valid(address: string) {
  return isAddress(address) && address.toLowerCase() !== zeroAddress;
}

export function PaymentLookup({ feeWallet }: { feeWallet?: string }) {
  const [address, setAddress] = useState("");
  const [submitted, setSubmitted] = useState<string>();
  const payer = feeWallet ?? submitted;
  const invalid = payer !== undefined && !valid(payer);
  const query = useQuery({
    queryKey: ["portal-payments", payer],
    queryFn: ({ signal }) => checkPayments(payer ?? "", signal),
    enabled: !!payer && !invalid,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
  });
  const checking = query.isFetching && (
    <span role="status" className="inline-flex items-center gap-2">
      <LoaderCircle
        aria-hidden
        className="size-4 animate-spin motion-reduce:animate-none"
      />
      Checking payments…
    </span>
  );
  const expired =
    query.error instanceof WorkspaceError && query.error.status === 401;
  const message = invalid
    ? "Enter a valid, non-zero wallet address."
    : query.error?.message;
  return (
    <div
      className={
        feeWallet !== undefined
          ? "min-w-0 space-y-4"
          : "max-w-3xl space-y-5 rounded-xl bg-card p-4 sm:p-6"
      }
    >
      {feeWallet !== undefined ? (
        <PaymentReference label="fee wallet" value={feeWallet} />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const next = address.trim();
            if (!valid(next)) {
              setSubmitted(next);
              return;
            }
            if (next === submitted) void query.refetch();
            else setSubmitted(next);
          }}
        >
          <label htmlFor="payer" className="text-sm font-medium">
            Paying wallet address
          </label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <Input
              id="payer"
              placeholder="0x…"
              autoComplete="off"
              spellCheck={false}
              className="h-11 font-mono"
              value={address}
              required
              aria-invalid={invalid}
              aria-describedby={message ? "payment-error" : undefined}
              onChange={(event) => {
                setAddress(event.target.value);
                setSubmitted(undefined);
              }}
            />
            <Button
              type="submit"
              className="h-11 min-w-48 shrink-0"
              disabled={query.isFetching}
            >
              {checking || (
                <>
                  <Search size={16} />
                  Check payments
                </>
              )}
            </Button>
          </div>
        </form>
      )}
      <div className="flex items-center gap-2 text-sm font-medium">
        <span aria-hidden className="size-2 rounded-full bg-link" /> Arbitrum
        One
      </div>
      {message && (
        <p role="alert" id="payment-error" className="text-sm text-destructive">
          {message}
        </p>
      )}
      {query.isLoading && (
        <div className="space-y-3">
          <InlineSkeleton
            label="Checking Spot payment"
            className="h-20 w-full"
          />
          <InlineSkeleton
            label="Checking Perps payment"
            className="h-20 w-full"
          />
        </div>
      )}
      <div aria-live="polite" className="empty:hidden">
        {query.data && !query.error && (
          <div className="grid min-w-0 grid-cols-1 gap-3">
            <PaymentResult product="Spot" result={query.data.spot} />
            <PaymentResult product="Perps" result={query.data.perps} />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-sm text-xs leading-5 text-muted-foreground">
          Wallet checks exclude manual credits and can’t confirm which setup
          claimed a payment.
        </p>
        {expired ? (
          <Button variant="outline" onClick={() => window.location.reload()}>
            Reload to sign in
          </Button>
        ) : (
          feeWallet !== undefined &&
          !invalid && (
            <Button
              variant="outline"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              {checking || (
                <>
                  <RefreshCw aria-hidden className="size-3.5" />
                  Check again
                </>
              )}
            </Button>
          )
        )}
      </div>
    </div>
  );
}
