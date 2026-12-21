import { TWAP_ELASTIC_CLIENT_URL } from "@orbs/domain/consts";
import { getAddress, isAddress } from "viem";
import { partnerLogOrigin } from "../../../../lib/partner-log-origin";

const versionFields = {
  "Spot SDK": ["sdkVersion"],
  "React SDK": ["reactSdkVersion", "reactsdkversion", "spotreactsdkversion"],
  UI: ["uiVersion"],
  Spot: ["spotVersion"],
  TWAP: ["twapVersion"],
};

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const adapters = params.getAll("adapter");
  const chain = params.get("chain");
  if (
    !adapters.length ||
    !adapters.every((adapter) => isAddress(adapter, { strict: false })) ||
    (chain !== null && !/^[1-9]\d*$/.test(chain))
  )
    return Response.json({ error: "Invalid deployment" }, { status: 400 });
  const fields = Object.values(versionFields).flat();
  try {
    const endpoint =
      process.env.SPOT_UI_LOGS_INDEX_URL || TWAP_ELASTIC_CLIENT_URL;
    const response = await fetch(`${endpoint.replace(/\/$/, "")}/_search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
      next: { revalidate: 300 },
      body: JSON.stringify({
        size: 1,
        track_total_hits: false,
        _source: ["timestamp", ...fields],
        sort: [{ timestamp: { order: "desc", unmapped_type: "date" } }],
        query: {
          bool: {
            must_not: partnerLogOrigin.must_not,
            filter: [
              ...partnerLogOrigin.filter,
              {
                bool: {
                  should: adapters.map((adapter) => ({
                    match_phrase: { adapter: getAddress(adapter) },
                  })),
                  minimum_should_match: 1,
                },
              },
              ...(chain ? [{ term: { chainId: Number(chain) } }] : []),
              {
                bool: {
                  should: fields.map((field) => ({ exists: { field } })),
                  minimum_should_match: 1,
                },
              },
            ],
          },
        },
      }),
    });
    if (!response.ok) throw new Error("Search failed");
    const result = await response.json();
    if (
      !result._shards?.total ||
      result._shards.failed ||
      result.timed_out ||
      !Array.isArray(result.hits?.hits)
    )
      throw new Error("UI logs unavailable");
    const event = result.hits.hits[0]?._source;
    const versions: Record<string, string> = {};
    for (const [label, aliases] of Object.entries(versionFields)) {
      const value = aliases
        .map((key) => event?.[key])
        .find(
          (v) => (typeof v === "string" && v.trim()) || typeof v === "number",
        );
      if (value !== undefined) versions[label] = String(value);
    }
    return Response.json({ versions, timestamp: event?.timestamp ?? null });
  } catch {
    return Response.json({ error: "UI logs unavailable" }, { status: 503 });
  }
}
