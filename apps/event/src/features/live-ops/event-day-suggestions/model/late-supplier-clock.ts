const MINUTE_MS = 60_000;
export const NOTICED_AT_SHARE = 0.6;

export type LateSupplierClock = {
  lateLabel: string | null;
  minutesLeft: number | null;
  shareLeft: number;
  nowShare: number | null;
};

const clampShare = (value: number) => Math.min(1, Math.max(0, value));

export function lateLabel(minutes: number): string | null {
  if (minutes <= 0) return null;
  if (minutes < 60) return `${minutes} min late`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min late` : `${hours} h late`;
}

export function lateSupplierClock(input: { dueAt: string | null; noticedAt: string; decideBy: string | null; nowMs: number }): LateSupplierClock {
  const due = input.dueAt ? Date.parse(input.dueAt) : NaN;
  const noticed = Date.parse(input.noticedAt);
  const decideBy = input.decideBy ? Date.parse(input.decideBy) : NaN;
  const late = Number.isFinite(due) ? lateLabel(Math.floor((input.nowMs - due) / MINUTE_MS)) : null;
  if (!Number.isFinite(decideBy)) return { lateLabel: late, minutesLeft: null, shareLeft: 0, nowShare: null };
  const minutesLeft = Math.max(0, Math.ceil((decideBy - input.nowMs) / MINUTE_MS));
  const window = decideBy - noticed;
  const shareLeft = window > 0 ? clampShare((decideBy - input.nowMs) / window) : 0;
  const nowShare = Number.isFinite(due) && window > 0
    ? NOTICED_AT_SHARE + (1 - NOTICED_AT_SHARE) * clampShare((input.nowMs - noticed) / window)
    : null;
  return { lateLabel: late, minutesLeft, shareLeft, nowShare };
}
