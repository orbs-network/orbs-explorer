import { useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

export function useSearchLocation() {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
}

/** Replace one query parameter in place (no new history entry) and notify location subscribers. */
export function replaceSearchParam(key: string, value: string | null) {
  const url = new URL(window.location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  window.history.replaceState(window.history.state, "", url);
  // A portal-owned query update should notify subscribers without triggering a Next page transition.
  window.dispatchEvent(
    new PopStateEvent("popstate", { state: window.history.state }),
  );
}
