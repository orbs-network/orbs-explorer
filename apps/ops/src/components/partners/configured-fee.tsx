import { getChain, shortenAddress } from "@orbs/domain/utils/utils";
import { liquidityHubFees } from "@/lib/liquidity-hub-fees";
import { configuredFeeDetails, type TakerProduct } from "@/lib/taker-fees";

function Rate({ children }: { children: string }) {
  return (
    <span className="inline-block whitespace-nowrap rounded-md bg-primary/10 px-1.5 font-medium leading-4 text-link">
      {children}
    </span>
  );
}

export function ConfiguredFee({
  partnerId,
  chainIds,
  product,
  summary = false,
  hubChains,
}: {
  partnerId: string;
  chainIds?: string[];
  product?: TakerProduct | "liquidityHub";
  hubChains?: number[];
  summary?: boolean;
}) {
  const hubOnly = product === "liquidityHub";
  const hub =
    hubOnly || (!product && hubChains?.length)
      ? liquidityHubFees(partnerId, hubChains ?? chainIds?.map(Number))
      : null;
  const { lines, token } = hubOnly
    ? { lines: [], token: undefined }
    : configuredFeeDetails(partnerId, chainIds, product, {
        showNetworks: false,
      });
  const explorer = token && getChain(token.chainId)?.blockExplorers?.default;
  return (
    <div
      className={`space-y-0.5 text-xs leading-5 whitespace-normal tabular-nums ${summary ? "" : "max-w-52"}`}
    >
      {summary && (
        <div className="text-muted-foreground">
          {hubOnly ? "Liquidity Hub fees · v1.13.11" : "Configured fee"}
        </div>
      )}
      {lines.length
        ? lines.map((line) => {
            const [label, rate, detail] = line.split(/(\d+(?:\.\d+)?%)/);
            return (
              <div className="[overflow-wrap:anywhere]" key={line}>
                {label}
                {rate && <Rate>{rate}</Rate>}
                {detail}
              </div>
            );
          })
        : !hub && <span className="text-muted-foreground">Unknown</span>}
      {token && (
        <div>
          <Rate>0%</Rate> if either token is{" "}
          {explorer ? (
            <a
              href={`${explorer.url}/token/${token.address}`}
              target="_blank"
              rel="noopener noreferrer"
              title={token.address}
              aria-label={`View ${token.address} on ${explorer.name}`}
              className="whitespace-nowrap text-link hover:underline"
            >
              {shortenAddress(token.address)}
            </a>
          ) : (
            <span className="break-all">{token.address}</span>
          )}
        </div>
      )}
      {hub && (
        <div>
          <div>
            {!hubOnly && "Liquidity Hub · "}Fixed fee{" "}
            <Rate>{`${hub.fixedBps} bps`}</Rate>
          </div>
          <div>
            Partner share of surplus{" "}
            {hub.partnerShare === null ? (
              "unknown"
            ) : (
              <Rate>{`${hub.partnerShare}%`}</Rate>
            )}
          </div>
          {summary && (
            <>
              {hub.userShare !== null && (
                <div>
                  User share of surplus <Rate>{`${hub.userShare}%`}</Rate>
                </div>
              )}
              <p className="mt-1 max-w-prose text-muted-foreground">
                Estimated gas is deducted from the output token. Surplus is the
                amount left above the user’s signed minimum after gas.
                {hub.partnerShare === 90 &&
                  " With 0.5% slippage and an unchanged execution price, the partner receives 45 bps of net output."}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
