const HOUR_MS = 60 * 60_000;
const DEFAULT_SECOND_ESCALATION_HOURS = 24;
const MAX_SECOND_ESCALATION_HOURS = 24 * 30;

export function secondEscalationWindowMs(raw: string | undefined): number {
  const hours = Number(raw?.trim());
  const valid = Number.isInteger(hours) && hours >= 1 && hours <= MAX_SECOND_ESCALATION_HOURS;
  return (valid ? hours : DEFAULT_SECOND_ESCALATION_HOURS) * HOUR_MS;
}
