import {
  ArrowUpRight,
  CircleCheck,
  CircleDashed,
  Clock3,
  Copy,
  Download,
  TriangleAlert,
} from "lucide-react";
import { useCopy } from "@orbs/domain/hooks/use-copy";
import { cn } from "@orbs/domain/utils/utils";
import { Button } from "@orbs/ui/controls/button";
import type { PaymentResultData } from "./features/admin/workspace-request";

const states = {
  success: {
    icon: CircleCheck,
    label: "Verified",
    tone: "bg-success/10 text-success",
  },
  missing: {
    icon: CircleDashed,
    label: "No match",
    tone: "bg-muted text-muted-foreground",
  },
  pending: { icon: Clock3, label: "Pending", tone: "bg-link/10 text-link" },
  unavailable: {
    icon: TriangleAlert,
    label: "Unavailable",
    tone: "bg-warning/10 text-warning",
  },
};

export function PaymentReference({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  const copy = useCopy();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <code className="min-w-0 select-all break-all text-xs leading-5">
        {value}
      </code>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 text-muted-foreground"
        title={"Copy " + label}
        aria-label={"Copy " + label}
        onClick={() => void copy(value)}
      >
        <Copy aria-hidden className="size-3.5" />
      </Button>
    </div>
  );
}

export function PaymentResult({
  product,
  result,
}: {
  product: "Spot" | "Perps";
  result: PaymentResultData;
}) {
  const { icon: Icon, label, tone } = states[result.status];
  const payment = result.status === "success" ? result.payment : undefined;
  return (
    <section className="min-w-0 rounded-xl border border-border/50 bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-x-2 sm:flex-row sm:items-baseline">
          <h2 className="text-sm font-semibold">{product}</h2>
          <span className="text-sm tabular-nums text-muted-foreground">
            {payment
              ? payment.amount + " USDC"
              : (product === "Spot" ? "1" : "0.1") + " USDC expected"}
          </span>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
            tone,
          )}
        >
          <Icon aria-hidden className="size-3.5" />
          {label}
        </span>
      </div>
      {result.status === "pending" && (
        <p className="mt-2 text-xs text-muted-foreground">
          Waiting for confirmation. Check again shortly.
        </p>
      )}
      {result.status === "unavailable" && (
        <p className="mt-2 text-xs text-muted-foreground">
          Verification couldn’t finish. Try again.
        </p>
      )}
      {payment && (
        <div className="mt-3 border-t border-border/50 pt-3">
          <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
            <span>Transaction hash</span>
            <span className="tabular-nums">Block {payment.block}</span>
          </div>
          <PaymentReference
            label={product + " transaction hash"}
            value={payment.hash}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
            >
              <a
                href={`https://arbiscan.io/tx/${payment.hash}`}
                target="_blank"
                rel="noreferrer"
              >
                Arbiscan <ArrowUpRight aria-hidden className="size-3.5" />
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
            >
              <a
                download={payment.hash + ".json"}
                href={
                  "data:application/json;charset=utf-8," +
                  encodeURIComponent(JSON.stringify(payment.receipt, null, 2))
                }
              >
                <Download aria-hidden className="size-3.5" />
                Receipt JSON
              </a>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
