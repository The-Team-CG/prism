import { useState } from "react";

type FirstCount = { roundKey: string; seconds: number } | null;

function startsRound(roundKey: string | undefined, secondsRemaining: number | null, first: FirstCount): roundKey is string {
  if (!roundKey || secondsRemaining === null || secondsRemaining <= 0) return false;
  return first?.roundKey !== roundKey || secondsRemaining > first.seconds;
}

function shareLeft(roundKey: string | undefined, secondsRemaining: number | null, first: FirstCount): number | null {
  if (!roundKey || secondsRemaining === null || !first) return null;
  if (first.roundKey !== roundKey || first.seconds <= 0) return null;
  return Math.max(0, Math.min(1, secondsRemaining / first.seconds));
}

export function useRoundTimeShare(roundKey: string | undefined, secondsRemaining: number | null): number | null {
  const [first, setFirst] = useState<FirstCount>(null);
  if (startsRound(roundKey, secondsRemaining, first)) setFirst({ roundKey, seconds: secondsRemaining! });
  return shareLeft(roundKey, secondsRemaining, first);
}
