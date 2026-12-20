export function isPortalPath(
  path: unknown,
): path is `/partner-portal${string}` {
  return typeof path === "string" && /^\/partner-portal(?:[/?]|$)/.test(path);
}

// Accept same-site page paths only. Normalize before checking the destination.
export function staffReturnPath(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  )
    return "/";
  const base = "https://ops.invalid";
  try {
    const url = new URL(value, base);
    if (
      url.origin !== base ||
      url.pathname.startsWith("//") ||
      url.pathname === "/login" ||
      url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/_next/")
    )
      return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}

export function staffLoginHref(path: string) {
  return "/login?" + new URLSearchParams({ returnTo: path });
}
