import { portalFetch } from "@/features/portal-admin/lib/telemetry/portal-fetch";

export async function depositRequest<T>(
  body: object,
  signal?: AbortSignal,
): Promise<T> {
  const response = await portalFetch("/api/admin-requests", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 401) window.location.reload();
  const result = await response.json();
  if (!response.ok)
    throw new Error(result?.error ?? "Couldn’t access deposits. Try again.");
  return result;
}
