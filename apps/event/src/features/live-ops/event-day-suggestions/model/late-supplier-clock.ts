const MINUTE_MS = 60_000;

export type LateSupplierClock = {
  minutesLate: number | null;
  minutesLeft: number | null;
  shareLeft: number;
  track: { noticed: number; now: number } | null;
};

const clampShare = (value: number) => Math.min(1, Math.max(0, value));

export function lateSupplierClock(input: { dueAt: string | null; noticedAt: string; decideBy: string | null; nowMs: number }): LateSupplierClock {
  const due = input.dueAt ? Date.parse(input.dueAt) : NaN;
  const noticed = Date.parse(input.noticedAt);
  const decideBy = input.decideBy ? Date.parse(input.decideBy) : NaN;
  const minutesLate = Number.isFinite(due) ? Math.max(0, Math.floor((input.nowMs - due) / MINUTE_MS)) : null;
  if (!Number.isFinite(decideBy)) return { minutesLate, minutesLeft: null, shareLeft: 0, track: null };
  const minutesLeft = Math.max(0, Math.ceil((decideBy - input.nowMs) / MINUTE_MS));
  const window = decideBy - noticed;
  const shareLeft = window > 0 ? clampShare((decideBy - input.nowMs) / window) : 0;
  const span = decideBy - due;
  const track = Number.isFinite(due) && span > 0
    ? { noticed: clampShare((noticed - due) / span), now: clampShare((input.nowMs - due) / span) }
    : null;
  return { minutesLate, minutesLeft, shareLeft, track };
}
