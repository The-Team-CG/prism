"use client";

import type { ReactNode } from "react";
import { Star, X } from "lucide-react";
import { useDocumentTitle } from "@prism/ui/document-title";
import { cn } from "@/app/components/ui/utils";

/**
 * The shared colour tokens, turned for the ink screen: cards and muted rows become glass on ink, text becomes white, so
 * every game's controls sit on the same dark surface without each one choosing its own colours.
 */
const INK_TOKENS = [
  "[--background:var(--prism-ink)]", "[--foreground:#ffffff]",
  "[--card:rgba(255,255,255,0.06)]", "[--card-foreground:#ffffff]",
  "[--muted:rgba(255,255,255,0.1)]", "[--muted-foreground:rgba(255,255,255,0.7)]",
  "[--secondary:rgba(255,255,255,0.08)]", "[--secondary-foreground:#ffffff]",
  "[--border:rgba(255,255,255,0.14)]", "[--input:rgba(255,255,255,0.3)]",
  "[--primary-soft:rgba(224,48,122,0.25)]", "[--prism-tint:rgba(255,255,255,0.08)]", "[--prism-page-strong:rgba(255,255,255,0.14)]",
].join(" ");

export interface GameFrameRounds {
  number: number;
  total: number;
}

/** Up to six rounds read as bars, the current one lit; more read as "3 / 10". */
function RoundMarks({ rounds }: { rounds: GameFrameRounds }) {
  const label = `Round ${rounds.number} of ${rounds.total}`;
  if (rounds.total > 6) return <span aria-label={label} className="rounded-full bg-white/12 px-3 py-1.5 text-xs font-bold tabular-nums">{rounds.number} / {rounds.total}</span>;
  return (
    <span role="img" aria-label={label} className="flex gap-1.5">
      {Array.from({ length: rounds.total }, (_, index) => (
        <span key={index} className={cn("h-1.5 w-6 rounded-full sm:w-10", index < rounds.number ? "bg-white" : "bg-white/25")} />
      ))}
    </span>
  );
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The score for a scored game. */
function ScoreChip({ score }: { score?: number | null }) {
  if (score === undefined || score === null) return null;
  return (
    <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-sm font-bold tabular-nums">
      <Star className="size-4 fill-[#f5b800] text-[#f5b800]" aria-hidden /><span className="sr-only">Score</span>{score}
    </span>
  );
}

/** The time left as a white bar that shrinks, red in the last ten seconds, with the clock (or Paused) beside it. */
function TimeBar({ secondsRemaining, timeShare, paused }: { secondsRemaining?: number | null; timeShare?: number | null; paused?: boolean }) {
  if (secondsRemaining === null || secondsRemaining === undefined) return null;
  const urgent = secondsRemaining > 0 && secondsRemaining <= 10;
  return (
    <div className="flex items-center gap-3 px-4 sm:px-8">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15" aria-hidden>
        <div className={cn("h-full rounded-full transition-[width] duration-1000 ease-linear", urgent ? "bg-danger" : "bg-white")} style={{ width: `${Math.round((timeShare ?? 1) * 100)}%` }} />
      </div>
      <time aria-label={`Time remaining: ${clock(secondsRemaining)}`} className={cn("min-w-11 text-right text-sm font-bold tabular-nums", urgent && "text-danger")}>
        {paused ? "Paused" : clock(secondsRemaining)}
      </time>
    </div>
  );
}

/**
 * Every game, the same frame: the whole screen in ink with a close button, the game and its round on the left, round
 * marks and the score on the right, and the time left as a white bar that shrinks. No tabs to tap by mistake.
 */
export function GamePlayFrame({ title, detail, rounds, score, closeHref, secondsRemaining, timeShare, paused, children }: {
  title: string;
  detail?: string | null;
  rounds?: GameFrameRounds | null;
  /** Shown for scored games only. */
  score?: number | null;
  closeHref: string;
  secondsRemaining?: number | null;
  /** How much of the round's time is left, for the bar; null shows the clock alone. */
  timeShare?: number | null;
  paused?: boolean;
  children: ReactNode;
}) {
  useDocumentTitle(`${title} · P.R.I.S.M.`);
  return (
    <div className="prism-shell flex min-h-dvh flex-col bg-ink text-ink-foreground" data-portal="guest">
      <header className="flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-8 sm:pt-5">
        <a href={closeHref} aria-label="Close the game" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/12 transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X className="size-5" aria-hidden />
        </a>
        <div className="min-w-0 flex-1">
          <h1 id="event-game-title" className="truncate text-sm font-bold sm:text-base">{title}</h1>
          {detail ? <p className="truncate text-xs font-semibold text-ink-foreground/60">{detail}</p> : null}
        </div>
        {rounds && rounds.total > 1 ? <RoundMarks rounds={rounds} /> : null}
        <ScoreChip score={score} />
      </header>
      <TimeBar secondsRemaining={secondsRemaining} timeShare={timeShare} paused={paused} />
      <main className={cn("mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 sm:px-8 sm:pt-8", INK_TOKENS)}>
        {children}
      </main>
    </div>
  );
}
