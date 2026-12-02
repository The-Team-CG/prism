import { useState } from "react";

/**
 * How much of the round's time is left, from 1 down to 0. The server sends only the deadline, so the phone takes the
 * first count it sees in a round as that round's length; a guest who joins late sees the bar from where they came in.
 */
export function useRoundTimeShare(roundKey: string | undefined, secondsRemaining: number | null): number | null {
  const [first, setFirst] = useState<{ roundKey: string; seconds: number } | null>(null);
  if (roundKey && secondsRemaining !== null && secondsRemaining > 0 && (first?.roundKey !== roundKey || secondsRemaining > first.seconds)) {
    setFirst({ roundKey, seconds: secondsRemaining });
  }
  if (!roundKey || secondsRemaining === null || !first || first.roundKey !== roundKey || first.seconds <= 0) return null;
  return Math.max(0, Math.min(1, secondsRemaining / first.seconds));
}
