export type SessionSteps = Record<
  "visit" | "attempt" | "success",
  { step: { value: number | null } }
>;
export function countSessions(rows: SessionSteps[]) {
  let visits = 0,
    attempts = 0,
    successes = 0;
  for (const row of rows) {
    const visit = row.visit.step.value;
    const attempt = row.attempt.step.value;
    const success = row.success.step.value;
    if (visit === null) continue;
    visits++;
    if (attempt === null || attempt <= visit) continue;
    attempts++;
    if (success !== null && success > attempt) successes++;
  }
  return { visits, attempts, successes };
}
