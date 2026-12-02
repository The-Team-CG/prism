import { useState } from "react";

type FirstCount = { roundKey: string; seconds: number } | null;

/** A count starts the round's length when it is the first seen this round, or longer than the one kept (time added). */
function startsRound(roundKey: string | undefined, secondsRemaining: number | null, first: FirstCount): roundKey is string {
  if (!roundKey || secondsRemaining === null || secondsRemaining <= 0) return false;
  return first?.roundKey !== roundKey || secondsRemaining > first.seconds;
}

function shareLeft(roundKey: string | undefined, secondsRemaining: number | null, first: FirstCount): number | null {
  if (!roundKey || secondsRemaining === null || !first) return null;
  if (first.roundKey !== roundKey || first.seconds <= 0) return null;
  return Math.max(0, Math.min(1, secondsRemaining / first.seconds));
}

/**
 * How much of the round's time is left, from 1 down to 0. The server sends only the deadline, so the phone takes the
 * first count it sees in a round as that round's length; a guest who joins late sees the bar from where they came in.
 */
export function useRoundTimeShare(roundKey: string | undefined, secondsRemaining: number | null): number | null {
  const [first, setFirst] = useState<FirstCount>(null);
  if (startsRound(roundKey, secondsRemaining, first)) setFirst({ roundKey, seconds: secondsRemaining! });
  return shareLeft(roundKey, secondsRemaining, first);
}
