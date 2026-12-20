export async function requestStaffSession(
  method: "POST" | "DELETE",
  caller: AbortSignal,
  credential?: string,
) {
  const signal = AbortSignal.any([caller, AbortSignal.timeout(15_000)]);
  signal.throwIfAborted();
  const signingIn = method === "POST";
  const fallback = signingIn
    ? "Sign-in failed. Try again."
    : "Sign-out failed. Try again.";
  if (signingIn && !credential) throw new Error(fallback);

  let response: Response;
  let result: { ok?: boolean; error?: string } | null;
  try {
    response = await fetch("/api/auth/session", {
      method,
      signal,
      ...(signingIn && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      }),
    });
    result = await response.json();
  } catch {
    caller.throwIfAborted();
    throw new Error(
      signal.aborted ? "Session request timed out. Try again." : fallback,
    );
  }
  signal.throwIfAborted();
  if (!response.ok || result?.ok !== true)
    throw new Error(result?.error || fallback);
}
