export const portalFetch: typeof fetch = (input, init) =>
  fetch(
    typeof input === "string" && input.startsWith("/api/")
      ? input.replace("/api/", "/api/portal-admin/")
      : input,
    init,
  );
