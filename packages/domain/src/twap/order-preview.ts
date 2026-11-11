import type { Order } from "./types";

/** Only actual successful fills with complete, matching-token amounts count as receipts. */
export function previewFilledAmount(
  order: Order,
  direction: "input" | "output",
): string | undefined {
  const chunks = (order.metadata.chunks ?? []).filter((chunk) =>
    /^success$/i.test(chunk.status),
  );
  if (!chunks.length) return;
  const expectedToken = order.order.witness[direction].token.toLowerCase();
  let total = BigInt(0);
  for (const chunk of chunks) {
    const raw = direction === "input" ? chunk.inAmount : chunk.outAmount;
    const token = direction === "input" ? chunk.inToken : chunk.outToken;
    if (
      typeof raw !== "string" ||
      !/^\d+$/.test(raw) ||
      (token && token.toLowerCase() !== expectedToken)
    )
      return;
    total += BigInt(raw);
  }
  return total.toString();
}
