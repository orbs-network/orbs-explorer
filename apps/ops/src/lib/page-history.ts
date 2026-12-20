export type PagePosition = { href: string; top: number };

/** Query controls describe a page's state; a selected partner order is its own page. */
export function pageIdentity(href: string): string | undefined {
  if (!href.startsWith("/") || href.startsWith("//")) return undefined;
  try {
    const url = new URL(href, "https://orbs.local");
    if (url.origin !== "https://orbs.local") return undefined;
    const partnerOrder = /^\/partners\/[^/]+\/?$/.test(url.pathname)
      ? url.searchParams.get("order_hash")?.toLowerCase()
      : undefined;
    return `${url.pathname}${partnerOrder ? `?order_hash=${partnerOrder}` : ""}`;
  } catch {
    return undefined;
  }
}

export function previousPageIndex(
  positions: Record<number, PagePosition>,
  currentIndex: number,
  currentHref: string,
  parentHref?: string,
): number | undefined {
  const currentPage = pageIdentity(currentHref);
  if (!currentPage) return undefined;
  return Object.keys(positions)
    .map(Number)
    .filter(
      (index) =>
        Number.isSafeInteger(index) && index >= 0 && index < currentIndex,
    )
    .sort((a, b) => b - a)
    .find((index) => {
      const identity = pageIdentity(positions[index].href);
      if (!identity || identity === currentPage) return false;
      if (!parentHref) return true;
      if (identity !== pageIdentity(parentHref)) return false;
      const parent = new URL(parentHref, "https://orbs.local");
      const candidate = new URL(positions[index].href, parent.origin);
      if (parent.pathname === "/performance")
        return candidate.search === parent.search;
      return ["view", "product", "order_set"].every(
        (key) =>
          candidate.searchParams.get(key) === parent.searchParams.get(key),
      );
    });
}
