import { ArrowUpRight, CircleCheck, Download } from "lucide-react";
type Result =
  | {
      status: "success";
      payment: { hash: string; block: string; amount: string; receipt: object };
    }
  | { status: "missing" | "pending" | "unavailable" };
export type PaymentResults = { spot: Result; perps: Result };

const messages = {
  missing: "No matching payment found.",
  pending: "Waiting for confirmation. Check again shortly.",
  unavailable: "Couldn’t verify this payment. Try again.",
};

export function PaymentResult({
  title,
  result,
}: {
  title: string;
  result: PaymentResults["spot"];
}) {
  const payment = result.status === "success" ? result.payment : undefined;
  return (
    <section className="border-t border-border pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {payment && (
          <span className="inline-flex items-center gap-2 text-sm font-medium">
            <CircleCheck
              aria-hidden
              size={18}
              className="text-emerald-600 dark:text-emerald-400"
            />
            Succeeded
          </span>
        )}
      </div>
      {result.status !== "success" && (
        <p className="mt-2 text-sm text-muted-foreground">
          {messages[result.status]}
        </p>
      )}
      {payment && (
        <>
          <p className="mt-2 text-sm">
            {payment.amount} USDC · Block {payment.block}
          </p>
          <p className="mt-2 break-all font-mono text-sm text-muted-foreground">
            {payment.hash}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-5 text-sm font-medium text-link">
            <a
              className="inline-flex min-h-11 items-center gap-1 hover:underline"
              target="_blank"
              rel="noreferrer"
              href={`https://arbiscan.io/tx/${payment.hash}`}
            >
              View on Arbiscan <ArrowUpRight size={16} />
            </a>
            <a
              className="inline-flex min-h-11 items-center gap-1 hover:underline"
              download={payment.hash + ".json"}
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(payment.receipt, null, 2))
              }
            >
              <Download size={16} /> Receipt JSON
            </a>
          </div>
        </>
      )}
    </section>
  );
}
