import Image from "next/image";
import { SUBPARTNER_WINDOW_MS } from "../onboarding/subpartner-registration";
import { useEffect, useState, type ReactNode } from "react";
import { Braces, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@orbs/ui/controls/button";
import { cn } from "@orbs/domain/utils/utils";
import { chainById, chainLogo } from "@/features/portal-admin/config/chains";
import { registrationJson, type AdminWorkspaceDetail } from "./admin-workspace";

const date = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const network = (id: number) => chainById(id)?.name ?? `Chain ${id}`;

function CopyButton({
  label,
  value,
  text,
}: {
  label: string;
  value: string;
  text?: string;
}) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Select the value and copy it manually.");
    }
  }
  return (
    <Button
      type="button"
      variant={text ? "secondary" : "ghost"}
      size={text ? "sm" : "icon"}
      className={
        text ? "min-h-11 shrink-0 gap-2" : "size-11 shrink-0 text-(--link)"
      }
      onClick={copy}
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
    >
      <Copy size={15} aria-hidden="true" />
      {text}
    </Button>
  );
}

function copyValue(label: string, value?: string | null) {
  return value ? (
    <span className="flex min-w-0 items-center justify-between gap-2">
      <span className="min-w-0 select-text font-mono text-[13px] [overflow-wrap:anywhere]">
        {value}
      </span>
      <CopyButton label={label} value={value} />
    </span>
  ) : null;
}

function Section({
  title,
  rows,
  horizontal = false,
}: {
  title: string;
  rows: [string, ReactNode][];
  horizontal?: boolean;
}) {
  const visible = rows.filter(([, value]) => value != null && value !== "");
  if (!visible.length) return null;
  return (
    <section
      className={cn(
        "min-w-0 rounded-2xl border border-(--border) bg-(--card) p-4 sm:p-5",
        horizontal && "lg:col-span-2",
      )}
    >
      <h3 className="mb-2 font-semibold">{title}</h3>
      <dl
        className={cn(
          "m-0 divide-y divide-(--border)",
          horizontal &&
            "sm:grid sm:grid-cols-3 sm:gap-4 sm:divide-y-0 lg:grid-cols-5",
        )}
      >
        {visible.map(([label, value]) => (
          <div
            key={label}
            className={cn(
              "grid min-h-12 items-center gap-1 py-2",
              !horizontal && "sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3",
            )}
          >
            <dt className="text-xs text-(--muted-foreground)">{label}</dt>
            <dd className="m-0 min-w-0 text-sm [overflow-wrap:anywhere]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function RegistrationTiming({ timestamp }: { timestamp: number }) {
  const expires = timestamp + SUBPARTNER_WINDOW_MS;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const remaining = expires - Date.now();
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), remaining + 1);
    return () => window.clearTimeout(timer);
  }, [expires]);
  const expired = now >= expires;
  return (
    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span>Signed {date.format(timestamp)}</span>
      <span className={expired ? "text-warning" : undefined}>
        {expired ? "Expired" : "Expires"} {date.format(expires)}
      </span>
    </p>
  );
}

export function WorkspaceOverview({
  workspace: w,
}: {
  workspace: AdminWorkspaceDetail;
}) {
  const owners = [
    ...new Set(
      [w.owner, ...w.owners].filter((owner): owner is string => !!owner),
    ),
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title="Setup details"
        rows={[
          ["Setup ID", copyValue("setup ID", w.id)],
          ["Dex ID", copyValue("Dex ID", w.affiliateId ?? w.partnerId)],
          [
            "Requested Partner ID",
            copyValue("requested Partner ID", w.requestedPartnerId),
          ],
          ["Website URL", copyValue("website URL", w.website)],
          [
            "Integration",
            w.integration === "ui"
              ? "Complete trading DEX"
              : w.integration === "api"
                ? "API integration"
                : w.integration === "existing"
                  ? "Existing DEX"
                  : null,
          ],
          [
            "Networks",
            w.product === "spot"
              ? w.spotNetworks?.map((n) => n.name).join(", ") ||
                "All supported networks"
              : w.chainIds.map(network).join(", "),
          ],
        ]}
      />
      <Section
        title="Wallets and fees"
        rows={[
          [
            "Connected wallet (unverified)",
            copyValue("connected wallet", w.claimedWallet),
          ],
          [
            "Owner wallets",
            w.reviewOnly
              ? null
              : owners.length
                ? owners.map((owner) => (
                    <div key={owner}>{copyValue("owner wallet", owner)}</div>
                  ))
                : "Unavailable",
          ],
          ["Revenue wallet", copyValue("revenue wallet", w.revenueWallet)],
          [
            "Platform fee",
            w.fee == null
              ? "Not specified"
              : `${(w.fee / 1000).toFixed(3)}% · ${w.fee / 10} bps`,
          ],
          [
            "Funding",
            !w.funded
              ? "Unverified — review required"
              : w.manualCredit
                ? "Manual credit verified"
                : "Payment verified",
          ],
          [
            "Deposit transaction",
            copyValue("deposit transaction", w.depositHash),
          ],
          [
            "Deposit network",
            w.depositChain && (
              <span className="inline-flex items-center gap-2">
                {chainById(w.depositChain) && (
                  <Image
                    unoptimized
                    src={chainLogo(w.depositChain)}
                    alt=""
                    width={20}
                    height={20}
                    className="size-5 shrink-0 rounded-full object-contain"
                  />
                )}
                {network(w.depositChain)}
              </span>
            ),
          ],
          [
            "Deposit amount",
            w.depositAmountUsdc && `${Number(w.depositAmountUsdc)} USDC`,
          ],
        ]}
      />
      {w.product === "perps" && !w.reviewOnly && (
        <section className="min-w-0 rounded-2xl border border-(--border) bg-(--card) p-4 sm:p-5 lg:col-span-2">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-semibold">
              <Braces size={18} className="text-(--link)" aria-hidden="true" />
              Signed registration JSON
            </h3>
            {w.registration && (
              <div className="flex flex-wrap gap-2">
                <CopyButton
                  label="signature"
                  value={w.registration.signature}
                  text="Copy signature"
                />
                <CopyButton
                  label="registration JSON"
                  value={registrationJson(w.registration)}
                  text="Copy JSON"
                />
              </div>
            )}
          </header>
          {w.registration && (
            <RegistrationTiming
              key={w.registration.timestamp}
              timestamp={w.registration.timestamp}
            />
          )}
          {w.registration ? (
            <pre className="mt-3 max-w-full select-text rounded-xl border border-(--border) bg-(--control-background) p-4 font-mono text-[13px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
              <code>{registrationJson(w.registration, 2)}</code>
            </pre>
          ) : (
            <p className="mt-3 text-sm text-(--muted-foreground)">
              A signed registration could not be verified for these setup
              details.
            </p>
          )}
        </section>
      )}
      <Section
        title="Activity"
        horizontal
        rows={[
          ["Created", date.format(new Date(w.createdAt))],
          [
            "GitHub review",
            w.pullRequest ? (
              <a
                className="inline-flex min-h-11 items-center text-(--link) hover:underline"
                href={`https://github.com/orbs-network/dex-setups/pull/${w.pullRequest}`}
                target="_blank"
                rel="noreferrer"
              >
                PR #{w.pullRequest}
              </a>
            ) : w.product === "perps" &&
              w.status === "pending" &&
              w.integration === "ui" &&
              !w.website ? (
              "Waiting for website URL"
            ) : null,
          ],
          ["Approved", w.approvedAt && date.format(new Date(w.approvedAt))],
          ["Approved by", w.approvedBy],
        ]}
      />
    </div>
  );
}
