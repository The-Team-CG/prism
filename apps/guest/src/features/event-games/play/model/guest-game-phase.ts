import type { PrismGamePublicState } from "@prism/types";

export type GuestGamePhase = "waiting" | "answering" | "locked" | "closed" | "reveal" | "finished";

type GameKind = PrismGamePublicState["game"]["kind"];

const SCORED_KINDS = new Set<GameKind>([
  "live-trivia", "bingo", "guess-picture", "family-feud", "word-scramble", "guess-picture-solo", "spot-the-difference",
]);

const STANDINGS_KINDS = new Set<GameKind>(["live-trivia", "bingo", "guess-picture", "spin-wheel", "family-feud"]);

const SOLO_KINDS = new Set<GameKind>([
  "word-scramble", "guess-picture-solo", "spot-the-difference", "would-you-rather", "this-or-that-solo",
]);

export function waitsOnRoom(kind: GameKind): boolean {
  return !SOLO_KINDS.has(kind);
}

export function isScoredGame(kind: GameKind): boolean {
  return SCORED_KINDS.has(kind);
}

function answersClosed(state: PrismGamePublicState, secondsRemaining: number | null): boolean {
  return state.status === "paused" || state.currentRound?.resultsOpen === true || secondsRemaining === 0;
}

export function guestGamePhase(state: PrismGamePublicState, secondsRemaining: number | null): GuestGamePhase {
  if (state.status === "scheduled" || state.status === "lobby") return "waiting";
  if (state.status === "completed" || state.status === "cancelled") return "finished";
  if (state.participant.roundOutcome) return "reveal";
  if (answersClosed(state, secondsRemaining)) return state.currentRound?.revealedAnswer ? "reveal" : "closed";
  return doneForThisRound(state) ? "locked" : "answering";
}

function doneForThisRound(state: PrismGamePublicState): boolean {
  if (state.game.kind === "split-the-room") return state.participant.hasSubmitted && state.participant.hasVoted === true;
  return state.participant.hasSubmitted;
}

export function showsStandings(state: PrismGamePublicState, phase: GuestGamePhase): boolean {
  if (!STANDINGS_KINDS.has(state.game.kind) || !state.leaderboard?.length) return false;
  return phase === "reveal" || phase === "closed" || phase === "finished";
}
