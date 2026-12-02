"use client";

import { useEffect, useRef } from "react";
import type { PrismGamePublicState } from "@prism/types";
import { PrismGuestShell } from "@prism/ui";
import { useGuestGamesHref, useGuestTabs } from "@/features/guest-shared/guest-tabs";
import { GameIdentityHelp } from "../../lobby/views/event-game-lobby-view";
import { Alert, AlertDescription } from "@prism/ui/components/alert";
import { Button } from "@prism/ui/components/button";
import { guestGamePhase, isScoredGame, showsStandings, waitsOnRoom, type GuestGamePhase } from "../model/guest-game-phase";
import { useServerRoundCountdown } from "../model/server-round-countdown";
import { useRoundTimeShare } from "../model/round-time-share";
import { useEventGamePlayViewModel } from "../view-models/use-event-game-play-view-model";
import { ActiveGameControls } from "./game-controls";
import { GamePlayFrame } from "./game-play-frame";
import { FinishedPanel, ownStanding, PhaseStatus, RevealBanner, StandingsPanel, WaitingPanel } from "./game-phase-panels";
import { useRankMovement } from "./use-rank-movement";

type PlayViewModel = ReturnType<typeof useEventGamePlayViewModel>;

export function EventGamePlayView({ sessionId }: { sessionId: string }) {
  const vm = useEventGamePlayViewModel(sessionId);
  const tabs = useGuestTabs("games");
  const closeHref = useGuestGamesHref();
  const gameState = vm.state;
  const deadlineAt = gameState?.currentRound?.deadlineAt;
  const secondsRemaining = useServerRoundCountdown(deadlineAt, gameState?.serverTime, gameState?.status === "paused");
  const timeShare = useRoundTimeShare(gameState?.currentRound?.key, secondsRemaining);
  const expiryRefreshKey = useRef<string | null>(null);

  useEffect(() => {
    if (gameState?.status !== "live" || !deadlineAt || secondsRemaining !== 0) return;
    const key = `${gameState.currentRound?.key ?? ""}:${deadlineAt}`;
    if (expiryRefreshKey.current === key) return;
    expiryRefreshKey.current = key;
    void vm.refresh();
  }, [deadlineAt, gameState, secondsRemaining, vm.refresh]);

  // A game with no state yet that cannot be opened stays in the pass, with a way forward.
  if (!gameState) {
    return (
      <PrismGuestShell eventName="Event game" tabs={tabs} layout="column" lead={<span />}>
        <SessionAvailability vm={vm} />
      </PrismGuestShell>
    );
  }
  // The game refreshes itself, so the frame carries no Refresh; forgetting the game is under the help.
  return (
    <GamePlayFrame
      title={gameState.game.title}
      detail={progressLabel(gameState)}
      rounds={gameState.currentRound && gameState.game.kind !== "bingo" ? { number: gameState.currentRound.number, total: gameState.currentRound.total } : null}
      score={isScoredGame(gameState.game.kind) ? gameState.participant.score ?? 0 : null}
      closeHref={closeHref}
      secondsRemaining={showsCountdown(gameState, secondsRemaining) ? secondsRemaining : null}
      timeShare={timeShare}
      paused={gameState.status === "paused"}
    >
      {vm.error ? <p role="alert" className="rounded-2xl bg-danger/20 px-4 py-3 text-sm font-semibold text-white">{vm.error}</p> : null}
      <GamePrompt state={gameState} />
      <GameSessionContent vm={vm} state={gameState} secondsRemaining={secondsRemaining} moreGamesHref={closeHref} />
    </GamePlayFrame>
  );
}

function progressLabel(state: PrismGamePublicState): string | null {
  const round = state.currentRound;
  if (!round) return state.status === "lobby" || state.status === "scheduled" ? "Waiting for the host" : null;
  if (state.game.kind === "bingo") return `${round.number} ${round.number === 1 ? "number" : "numbers"} called`;
  if (round.total <= 1) return null;
  const noun = state.game.kind === "live-trivia" ? "Question" : "Round";
  return `${noun} ${round.number} of ${round.total}`;
}

/** The clock matters while the room can answer; once the round's results window opens it would only read 0:00. */
function showsCountdown(state: PrismGamePublicState, secondsRemaining: number | null): boolean {
  if (secondsRemaining === null || state.currentRound?.resultsOpen) return false;
  return state.status === "live" || state.status === "paused";
}

/** The question or word, large on the ink; nothing before the game starts or after it ends, where the panels speak. */
function GamePrompt({ state }: { state: PrismGamePublicState }) {
  if (!state.currentPrompt || state.status === "lobby" || state.status === "scheduled" || state.status === "completed" || state.status === "cancelled") return null;
  // Word Scramble lays its letters out as tiles to tap, so the prompt says what to do instead of repeating them.
  if (state.game.kind === "word-scramble" && state.currentPrompt.replace(/[^\p{L}\p{N}]/gu, "").length <= 14 && !state.participant.roundOutcome) {
    return <section aria-label="Current prompt" className="pt-4 text-center"><p className="font-heading text-2xl font-semibold tracking-tight text-white/90">Unscramble the word</p></section>;
  }
  const short = state.currentPrompt.length <= 16;
  return (
    <section aria-label="Current prompt" className="py-2 text-center">
      <p className={`break-words font-heading font-semibold leading-tight tracking-tight ${short ? "text-4xl tracking-[0.12em] sm:text-6xl" : "text-[26px] sm:text-[40px]"}`}>{state.currentPrompt}</p>
    </section>
  );
}

/** A session that cannot be opened from this device: say why, and offer a way forward instead of a dead end. */
function SessionUnavailable({ message }: { message: string | null }) {
  return (
    <section className="grid gap-3">
      {message ? (
        <Alert variant="destructive" role="alert" className="rounded-xl">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
      <div className="rounded-2xl border border-border bg-card p-4">
        <h1 className="text-xl font-semibold">Game session unavailable</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">Join again with the host’s PIN or go back to where you were.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button asChild className="h-11">
            <a href="/games/join">Join with a PIN</a>
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => window.history.back()}>
            Back
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Before a game has state: opening it, or why it cannot be opened from this device. */
function SessionAvailability({ vm }: { vm: PlayViewModel }) {
  if (vm.error) return <SessionUnavailable message={vm.error} />;
  if (vm.status === "loading") {
    return <p role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Opening your game…</p>;
  }
  if (vm.status === "error") return <SessionUnavailable message={null} />;
  return null;
}

function showsControls(phase: GuestGamePhase): boolean {
  return phase !== "waiting" && phase !== "finished";
}

function showsPhaseStatus(state: PrismGamePublicState, phase: GuestGamePhase): boolean {
  const kind = state.participant.gameData?.kind;
  const audienceReceipt = kind === "live-poll" || kind === "presenter-deck" || kind === "word-cloud" || kind === "open-qa";
  return waitsOnRoom(state.game.kind) && !(phase === "locked" && state.status === "live" && audienceReceipt);
}

/** One screen per moment of the round: get ready, answer, wait, see how you did, then the standings. */
function GameSessionContent({ vm, state, secondsRemaining, moreGamesHref }: { vm: PlayViewModel; state: PrismGamePublicState; secondsRemaining: number | null; moreGamesHref: string }) {
  const phase = guestGamePhase(state, secondsRemaining);
  const rank = ownStanding(state)?.rank ?? null;
  const movement = useRankMovement(state.currentRound?.key, rank);
  return (
    <section aria-labelledby="event-game-title" className="grid gap-4 [&>details]:justify-self-center">
      {phase === "waiting" ? <WaitingPanel alias={vm.participantAlias} /> : null}
      {phase === "finished" ? <FinishedPanel state={state} scored={isScoredGame(state.game.kind)} moreGamesHref={moreGamesHref} /> : null}
      {phase === "reveal" ? <RevealBanner state={state} standing={{ rank, movement }} /> : null}
      {showsControls(phase) ? (
        <ActiveGameControls
          state={state}
          secondsRemaining={secondsRemaining}
          busy={vm.actionBusy}
          mediaUrl={vm.mediaUrl}
          comparisonMediaUrl={vm.comparisonMediaUrl}
          mediaError={vm.mediaError}
          onSubmit={vm.submitAction}
        />
      ) : null}
      {showsPhaseStatus(state, phase) ? <PhaseStatus phase={phase} paused={state.status === "paused"} scored={isScoredGame(state.game.kind)} /> : null}
      {showsStandings(state, phase) ? <StandingsPanel state={state} title={phase === "finished" ? "Where everyone finished" : "Standings"} /> : null}
      <GameIdentityHelp alias={vm.participantAlias} onLeave={vm.exitGames} onInk />
    </section>
  );
}
