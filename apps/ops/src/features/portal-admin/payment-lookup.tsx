"use client";

import { useRef, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { isAddress, zeroAddress } from "viem";
import { Button } from "@orbs/ui/controls/button";
import { Input } from "@orbs/ui/controls/input";
import { InlineSkeleton } from "@/components/loading-skeletons";
import { PaymentResult, type PaymentResults } from "./payment-result";

export function PaymentLookup() {
  const [address, setAddress] = useState("");
  const [results, setResults] = useState<PaymentResults>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const payer = address.trim();
  const invalid = !isAddress(payer) || payer === zeroAddress;

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    if (invalid) return setError("Enter a valid, non-zero wallet address.");
    active.current = true;
    setBusy(true);
    setResults(undefined);
    setError("");
    try {
      const response = await fetch("/api/portal-admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: payer }),
        signal: AbortSignal.timeout(50000),
      });
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (response.status === 429)
        return setError("Too many requests. Try again in a minute.");
      if (!response.ok) return setError("Couldn’t check payments. Try again.");
      setResults(await response.json());
    } catch {
      setError("Couldn’t reach the payment service. Try again.");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-5 rounded-xl bg-card p-4 sm:p-6">
      <p className="text-sm text-muted-foreground">
        Check the latest Spot fee transfer and Perps deposit on Arbitrum One.
      </p>
      <form onSubmit={check}>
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
            disabled={busy}
            aria-invalid={!!error && invalid}
            aria-describedby={error ? "payment-error" : undefined}
            onChange={(event) => {
              setAddress(event.target.value);
              setResults(undefined);
              setError("");
            }}
          />
          <Button type="submit" className="h-11 shrink-0" disabled={busy}>
            <Search size={16} />
            Check payments
          </Button>
        </div>
        {error && (
          <p
            id="payment-error"
            className="mt-3 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        )}
      </form>
      {busy && (
        <InlineSkeleton label="Checking payments" className="h-14 w-full" />
      )}
      <div aria-live="polite" className="empty:hidden">
        {results && (
          <div className="grid gap-5">
            <PaymentResult title="Spot fee transfer" result={results.spot} />
            <PaymentResult title="Perps deposit" result={results.perps} />
            <p className="text-sm text-muted-foreground">
              Receipts show wallet payments. They don’t identify a setup or
              include manual credits.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
