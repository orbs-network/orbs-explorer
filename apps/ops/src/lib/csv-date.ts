// CSV headers or the timezone column identify UTC. Keep seconds for close events.
export function csvDate(value: unknown) {
  if (typeof value !== "string") return value;
  return value.replace(
    /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})\b/g,
    (stamp) => {
      const time = Date.parse(stamp);
      return Number.isFinite(time)
        ? new Date(time).toISOString().slice(0, 19).replace("T", " ")
        : stamp;
    },
  );
}
