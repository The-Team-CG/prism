import type { ReactNode } from "react";
import type { PrismGamePublicState } from "@prism/types";
import { ArrowDown, ArrowUp, CheckCircle2, Clock3, Crown, Flame, Hourglass, Trophy, Tv, XCircle } from "lucide-react";
import { cn } from "@/app/components/ui/utils";
import { ConfettiBurst, GameStandings, useCountUp } from "@prism/ui/event-games";
import type { GuestGamePhase } from "../model/guest-game-phase";

function PhaseBanner({ tone, icon, title, children }: { tone: "good" | "bad" | "calm"; icon: ReactNode; title: string; children?: ReactNode }) {
  // On the ink game screen: green for a right answer, glass for the rest.
  const tones = {
    good: "bg-[var(--prism-success)] text-white",
    bad: "bg-white/10 text-white",
    calm: "bg-white/[0.06] text-white ring-1 ring-white/10",
  } as const;
  return (
    <section role="status" aria-live="polite" className={`relative flex items-center gap-4 rounded-3xl px-5 py-4 ${tones[tone]}`}>
      <span className="shrink-0" aria-hidden="true">{icon}</span>
      <div className="min-w-0">
        <p className="font-heading text-xl font-bold leading-tight">{title}</p>
        {children ? <div className="mt-0.5 text-sm opacity-90">{children}</div> : null}
      </div>
    </section>
  );
}

function outcomeTitle(kind: PrismGamePublicState["game"]["kind"], outcome: NonNullable<PrismGamePublicState["participant"]["roundOutcome"]>): string {
  if (outcome.isCorrect) return kind === "bingo" ? "Bingo!" : "Correct!";
  return outcome.points > 0 ? "Good try" : "Not this time";
}

type RoundOutcome = NonNullable<PrismGamePublicState["participant"]["roundOutcome"]>;

/** The points landing, counted up, then the right answer for a guest who missed it. */
function OutcomeDetail({ outcome, revealedAnswer }: { outcome: RoundOutcome; revealedAnswer?: string }) {
  const points = useCountUp(outcome.points);
  return (
    <>
      {outcome.points > 0 ? <p className="text-2xl font-black tabular-nums" aria-label={`Plus ${outcome.points} points`}>+{points} points</p> : null}
      {!outcome.isCorrect && revealedAnswer ? <p>The answer was <strong>{revealedAnswer}</strong>.</p> : null}
    </>
  );
}

/** Where the guest stands now: their place, how far they moved this round, and a streak worth celebrating. */
export interface RevealStanding {
  rank: number | null;
  movement: number | null;
}

function StandingLine({ standing, streak }: { standing: RevealStanding; streak?: number }) {
  const { rank, movement } = standing;
  if (rank === null && !(streak && streak > 1)) return null;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold">
      {rank !== null ? <span>You’re #{rank}</span> : null}
      {movement ? (
        <span className="inline-flex items-center gap-0.5">
          {movement > 0 ? <ArrowUp className="size-4" aria-hidden="true" /> : <ArrowDown className="size-4" aria-hidden="true" />}
          {Math.abs(movement)} {Math.abs(movement) === 1 ? "place" : "places"}
        </span>
      ) : null}
      {streak && streak > 1 ? <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5"><Flame className="size-4 text-[#f2b134]" aria-hidden="true" />{streak} in a row</span> : null}
    </p>
  );
}

/** The moment a guest finds out how they did: their result, or the answer if they did not play the round. */
export function RevealBanner({ state, standing }: { state: PrismGamePublicState; standing: RevealStanding }) {
  const outcome = state.participant.roundOutcome;
  const revealedAnswer = state.currentRound?.revealedAnswer;
  if (outcome) {
    return (
      <PhaseBanner
        tone={outcome.isCorrect ? "good" : "bad"}
        icon={outcome.isCorrect ? <CheckCircle2 className="size-10" /> : <XCircle className="size-10" />}
        title={outcomeTitle(state.game.kind, outcome)}
      >
        {outcome.isCorrect ? <ConfettiBurst /> : null}
        <OutcomeDetail outcome={outcome} revealedAnswer={revealedAnswer} />
        <StandingLine standing={standing} streak={outcome.streak} />
      </PhaseBanner>
    );
  }
  return (
    <PhaseBanner tone="calm" icon={<Clock3 className="size-9 text-white/70" />} title="Time’s up">
      {revealedAnswer ? <p>The answer was <strong>{revealedAnswer}</strong>.</p> : null}
      <StandingLine standing={standing} />
    </PhaseBanner>
  );
}

const STATUS_COPY: Partial<Record<GuestGamePhase, { title: string; detail: string }>> = {
  locked: { title: "Answer locked in", detail: "Hang tight. The answer shows when time runs out." },
  closed: { title: "Answers are closed", detail: "Watch the screen. The game moves on in a moment." },
};

/** Polls and audience games have no right answer, so their waiting line talks about results instead. */
const UNSCORED_STATUS_COPY: Partial<Record<GuestGamePhase, { title: string; detail: string }>> = {
  locked: { title: "You’re in", detail: "Thanks! The room’s results show on the big screen." },
  closed: { title: "Voting is closed", detail: "Watch the screen for the results." },
};

/** A short line under the controls while a guest waits on the room. */
export function PhaseStatus({ phase, paused, scored }: { phase: GuestGamePhase; paused: boolean; scored: boolean }) {
  if (paused && phase !== "reveal") {
    return <PhaseBanner tone="calm" icon={<Hourglass className="size-8 text-white/70" />} title="Paused by the host">The game picks up again shortly.</PhaseBanner>;
  }
  const copy = (scored ? STATUS_COPY : UNSCORED_STATUS_COPY)[phase];
  if (!copy) return null;
  return <PhaseBanner tone="calm" icon={<Hourglass className="size-8 animate-pulse text-white/70" />} title={copy.title}>{copy.detail}</PhaseBanner>;
}

/** Before the host starts: you are in, what to watch, and the name you play under. */
export function WaitingPanel({ alias }: { alias: string | null }) {
  return (
    <section className="grid flex-1 place-items-center content-center gap-3 py-10 text-center" role="status">
      <span className="relative grid size-24 place-items-center rounded-full bg-white/10" aria-hidden="true">
        <span className="absolute inset-0 animate-ping rounded-full bg-white/10" />
        <Tv className="size-11" />
      </span>
      <p className="mt-2 font-heading text-[40px] font-semibold leading-none tracking-tight">You’re in!</p>
      <p className="max-w-xs text-base text-white/75">Watch the big screen. The first question appears here when the host starts.</p>
      {alias ? <p className="mt-2 rounded-full bg-white/12 px-4 py-2 text-sm font-semibold">You play as {alias}</p> : null}
    </section>
  );
}

/** The guest's own row in the public standings, matched by the anonymous name the server gave them. */
export function ownStanding(state: PrismGamePublicState) {
  return state.leaderboard?.find((entry) => entry.label === state.participant.participantAlias) ?? null;
}

function ordinal(rank: number): string {
  const tail = rank % 100 >= 11 && rank % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[rank % 10] ?? "th";
  return `${rank}${tail}`;
}

const STEP_STYLE: Record<number, string> = { 1: "h-36 bg-white/[0.18]", 2: "h-28 bg-white/[0.12]", 3: "h-20 bg-white/[0.08]" };
const AVATAR_STYLE: Record<number, string> = { 1: "bg-[#f5b800] size-14", 2: "bg-[#40a0d0] size-12", 3: "bg-[#1c7a70] size-12" };

/** The top three on steps, second and third either side of the winner; the guest's own step is ringed. */
function Podium({ entries, own }: { entries: NonNullable<PrismGamePublicState["leaderboard"]>; own: string }) {
  const top = [2, 1, 3].map((place) => entries.find((entry) => entry.rank === place)).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  if (top.length < 2) return null;
  return (
    <ol aria-label="Podium" className="grid grid-cols-3 items-end gap-2 sm:gap-4">
      {top.map((entry) => (
        <li key={`${entry.rank}-${entry.label}`} className="grid justify-items-center gap-2 text-center">
          <span aria-hidden className={cn("grid place-items-center rounded-full border-4 border-white text-lg font-bold text-white shadow-lg", AVATAR_STYLE[entry.rank] ?? "size-12 bg-white/20", entry.label === own && "ring-4 ring-[#f5cf55]")}>
            {entry.rank === 1 ? <Crown className="size-6" /> : entry.label.slice(0, 1).toUpperCase()}
          </span>
          <span className="w-full truncate text-sm font-bold">{entry.label === own ? "You" : entry.label}</span>
          <span className="text-xs font-semibold tabular-nums text-white/70">{entry.score}</span>
          <span className={cn("grid w-full place-items-start justify-center rounded-t-2xl pt-2 font-heading text-4xl font-semibold", STEP_STYLE[entry.rank] ?? "h-16 bg-white/5")}>{entry.rank}</span>
        </li>
      ))}
    </ol>
  );
}

function FinalScore({ state, rank }: { state: PrismGamePublicState; rank: number | null }) {
  const score = useCountUp(state.participant.score ?? 0, 1200);
  const players = state.leaderboard?.length ?? 0;
  return (
    <p className="text-lg font-semibold text-white/85" aria-label={`${state.participant.score ?? 0} points${rank !== null ? `, ${ordinal(rank)}${players > 1 ? ` of ${players}` : ""}` : ""}`}>
      <span className="tabular-nums text-[#f5b800]">{score}</span> points{rank !== null ? <> · {ordinal(rank)}{players > 1 ? ` of ${players}` : ""}</> : null}
    </p>
  );
}

function finishedTitle(cancelled: boolean, rank: number | null, scored: boolean): string {
  if (cancelled) return "This game has ended";
  if (rank === 1) return "You won!";
  if (rank !== null && rank <= 3) return "On the podium!";
  return scored ? "Nice one!" : "Thanks for playing!";
}

/**
 * The end of a game: a headline, the score counted up with your place, the podium for a shared game, and the way back
 * to the event's games. Confetti for a podium finish.
 */
export function FinishedPanel({ state, scored, moreGamesHref }: { state: PrismGamePublicState; scored: boolean; moreGamesHref: string }) {
  const rank = ownStanding(state)?.rank ?? null;
  const cancelled = state.status === "cancelled";
  const leaderboard = state.leaderboard ?? [];
  return (
    <section className="relative grid gap-6 py-4 text-center" role="status">
      {rank !== null && rank <= 3 && !cancelled ? <ConfettiBurst /> : null}
      <div className="grid justify-items-center gap-2">
        {leaderboard.length < 2 ? <Trophy className="size-14 text-[#f5b800]" aria-hidden="true" /> : null}
        <p className="font-heading text-[40px] font-semibold leading-none tracking-tight">{finishedTitle(cancelled, rank, scored)}</p>
        {scored && !cancelled ? <FinalScore state={state} rank={rank} /> : null}
      </div>
      {!cancelled ? <Podium entries={leaderboard} own={state.participant.participantAlias} /> : null}
      <a href={moreGamesHref} className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-semibold text-primary-foreground shadow-[0_5px_0_#6e0f3d] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60">
        More games
      </a>
    </section>
  );
}

export function StandingsPanel({ state, title }: { state: PrismGamePublicState; title: string }) {
  return (
    <section className="grid gap-3" aria-label="Live standings">
      <h2 className="px-1 font-heading text-lg font-bold">{title}</h2>
      <GameStandings entries={state.leaderboard ?? []} highlightLabel={state.participant.participantAlias} onInk />
    </section>
  );
}
