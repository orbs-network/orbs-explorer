const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
export const reportTime = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function money(micros?: number) {
  return typeof micros === "number" ? dollars.format(micros / 1_000_000) : "—";
}
