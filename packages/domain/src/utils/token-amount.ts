import { formatUnits } from "viem";

/** Format only when token decimals and nonnegative integer raw units are known. */
export function tokenUnits(
  raw: unknown,
  decimals: unknown,
): string | undefined {
  if (
    typeof raw !== "string" ||
    !/^\d+$/.test(raw.trim()) ||
    typeof decimals !== "number" ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 255
  )
    return;
  return formatUnits(BigInt(raw.trim()), decimals);
}

/** Round without losing integer precision; keep small amounts legible without scientific notation. */
export function compactTokenAmount(amount: string): string {
  const [integer, fraction = ""] = amount.split(".");
  const leadingZeros = fraction.match(/^0*/)?.[0].length ?? 0;
  const precision = integer === "0" ? Math.min(leadingZeros + 4, 12) : 4;
  if (integer === "0" && leadingZeros >= 12 && /[1-9]/.test(fraction))
    return "<0.000000000001";
  const kept = fraction.slice(0, precision).padEnd(precision, "0");
  const roundUp = (fraction[precision] ?? "0") >= "5";
  const rounded = (BigInt(`${integer}${kept}`) + BigInt(roundUp ? 1 : 0))
    .toString()
    .padStart(precision + 1, "0");
  const grouped = rounded
    .slice(0, -precision)
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const short = rounded.slice(-precision).replace(/0+$/, "");
  return `${grouped}${short ? `.${short}` : ""}`;
}
