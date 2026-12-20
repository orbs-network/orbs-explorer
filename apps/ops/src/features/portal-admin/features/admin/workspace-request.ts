import { portalFetch } from "../../lib/telemetry/portal-fetch";
import { isSetup, type Setup } from "./setups";

export class WorkspaceError extends Error {
  constructor(
    message: string,
    readonly reference?: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

const known = new Set([
  "Portal admin access is not configured in Ops.",
  "Partner Portal URL is not configured correctly.",
  "Portal admin endpoint was not found.",
  "Partner Portal could not authenticate Ops.",
]);

async function request<T>(
  signal: AbortSignal,
  parse: (data: unknown) => T,
  address?: string,
): Promise<T> {
  const timeout = AbortSignal.timeout(50000);
  let reference: string | undefined;
  try {
    const response = await portalFetch(
      address === undefined ? "/api/setups" : "/api/payments",
      {
        ...(address === undefined
          ? { method: "GET" }
          : {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ address }),
            }),
        cache: "no-store",
        signal: AbortSignal.any([signal, timeout]),
      },
    );
    reference = response.headers.get("X-Request-Id") ?? undefined;
    if (!response.ok) {
      const message = (await response.json().catch(() => null))?.error;
      const errors: Record<number, string> = {
        400:
          address === undefined
            ? "Invalid setup request. Reload this page."
            : "Enter a valid, non-zero wallet address.",
        401: "Your session expired. Reload to sign in again.",
        403: "Access denied. Ask an Ops administrator to check your permissions.",
        429: "Too many requests. Wait a minute and try again.",
        504: "Partner Portal timed out. Try again.",
      };
      throw new WorkspaceError(
        errors[response.status] ??
          (known.has(message)
            ? message
            : "Partner Portal is unavailable. Try again."),
        reference,
        response.status,
      );
    }
    try {
      return parse(await response.json());
    } catch {
      throw new WorkspaceError(
        "Unexpected Partner Portal response. Try again.",
        reference,
      );
    }
  } catch (error) {
    if (signal.aborted || error instanceof WorkspaceError) throw error;
    throw new WorkspaceError(
      timeout.aborted
        ? "Partner Portal timed out."
        : "Could not read the Portal response. Check your connection.",
      reference,
    );
  }
}

export function listSetups(signal: AbortSignal) {
  return request(signal, (data): Setup[] => {
    if (
      !data ||
      typeof data !== "object" ||
      !("setups" in data) ||
      !Array.isArray(data.setups) ||
      !data.setups.every(isSetup)
    )
      throw new Error();
    return data.setups;
  });
}

export type PaymentResultData =
  | {
      status: "success";
      payment: { hash: string; block: string; amount: string; receipt: object };
    }
  | { status: "missing" | "pending" | "unavailable" };

function parseProduct(value: unknown): PaymentResultData {
  const result = value as PaymentResultData | undefined;
  if (
    result?.status === "missing" ||
    result?.status === "pending" ||
    result?.status === "unavailable"
  )
    return { status: result.status };
  if (result?.status === "success") {
    const p = result.payment;
    if (
      p &&
      typeof p.hash === "string" &&
      /^0x[0-9a-f]{64}$/i.test(p.hash) &&
      typeof p.block === "string" &&
      typeof p.amount === "string" &&
      p.receipt &&
      typeof p.receipt === "object" &&
      !Array.isArray(p.receipt)
    )
      return result;
  }
  return { status: "unavailable" };
}
export function checkPayments(address: string, signal: AbortSignal) {
  return request(
    signal,
    (data) => {
      const results = data as { spot?: unknown; perps?: unknown } | null;
      return {
        spot: parseProduct(results?.spot),
        perps: parseProduct(results?.perps),
      };
    },
    address,
  );
}
