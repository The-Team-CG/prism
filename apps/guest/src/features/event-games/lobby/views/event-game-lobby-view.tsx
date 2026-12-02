"use client";

import { UserRound } from "lucide-react";
import { cn } from "@/app/components/ui/utils";
import { PrismGuestShell } from "@prism/ui";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { useGuestTabs } from "@/features/guest-shared/guest-tabs";
import { HostGamePinPanel } from "../../join/views/host-game-pin-panel";
import { GameTile } from "../../tiles/views/game-tile";
import { useEventGameLobbyViewModel } from "../view-models/use-event-game-lobby-view-model";

type LobbyViewModel = ReturnType<typeof useEventGameLobbyViewModel>;

/**
 * The event's games: a tile for each game to play on your own, the first Play filled, and the host's game by PIN in an
 * ink panel beside them. Inside the guest pass it sits under the Games tab; opened from a shared link it stands alone.
 */
export function EventGameLobbyView({ eventSlug }: { eventSlug: string }) {
  const vm = useEventGameLobbyViewModel(eventSlug);
  const tabs = useGuestTabs("games");
  const lobby = vm.lobby;

  return (
    <PrismGuestShell
      eventName={lobby ? lobby.eventName : "Event games"}
      tabs={tabs}
      layout="wide"
      lead={
        <div className="grid gap-3 sm:flex sm:items-end">
          <div className="grid min-w-0 flex-1 gap-1">
            {/* The host's two brand colours as flat segments: host branding, set by PMCM for this lobby. */}
            <div className="mb-2 flex h-1 w-16 overflow-hidden rounded-sm" aria-hidden="true">
              <span className="flex-1" style={{ backgroundColor: lobby?.branding.primaryColor ?? "var(--primary)" }} />
              <span className="flex-1" style={{ backgroundColor: lobby?.branding.secondaryColor ?? "var(--primary)" }} />
            </div>
            {lobby?.branding.logoUrl ? <img src={lobby.branding.logoUrl} alt={`${lobby.eventName} logo`} className="mb-2 max-h-12 max-w-40 object-contain" /> : null}
            <p className="text-sm font-semibold text-muted-foreground">{lobby?.eventName ?? "Games"}</p>
            <h1 id="event-game-lobby-title" className="font-heading text-[40px] font-semibold leading-none tracking-tight text-foreground">Let&apos;s play</h1>
          </div>
          <GameIdentityHelp alias={vm.participantAlias} onLeave={vm.participantAlias ? vm.exitGames : undefined} />
        </div>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid min-w-0 gap-3">
          {vm.error && vm.status !== "error" ? <p role="alert" className="text-sm text-danger">{vm.error}</p> : null}
          <LobbyGames vm={vm} />
        </div>
        <HostGamePinPanel expectedEventSlug={eventSlug} className="lg:sticky lg:top-6" />
      </div>
    </PrismGuestShell>
  );
}

function LobbyGames({ vm }: { vm: LobbyViewModel }) {
  const lobby = vm.lobby;
  if (vm.status === "loading") return <LoadingState label="Loading games…" className="rounded-3xl border border-border bg-card p-5" />;
  if (vm.status === "error") {
    return (
      <section className="rounded-3xl border border-border bg-card p-5">
        <p className="font-semibold text-foreground">The games could not be opened.</p>
        <p className="mt-1 text-sm text-muted-foreground">{vm.error ?? "Check the event link and try again."}</p>
        <Button type="button" variant="outline" className="mt-3 h-11" onClick={() => void vm.reload()}>Try again</Button>
      </section>
    );
  }
  if (!lobby || lobby.games.length === 0) {
    return (
      <p className="rounded-3xl border border-border bg-card p-5 text-sm leading-6 text-muted-foreground">
        No games to play on your own right now. Join the host&apos;s game when a PIN is on the screen.
      </p>
    );
  }
  return (
    <section aria-label="Play on your own">
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
        {lobby.games.map((game, index) => (
          <GameTile key={game.id} game={game} filled={index === 0} busy={vm.startingGameId !== null} onPlay={() => void vm.startGame(game.id)} />
        ))}
      </ul>
    </section>
  );
}

/** The game name, said once as a chip, with what it means and a way to forget it on this phone. */
export function GameIdentityHelp({ alias, onLeave, onInk = false }: { alias?: string | null; onLeave?: () => void; onInk?: boolean }) {
  return (
    <details className="group relative text-sm">
      <summary className={cn("flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 font-semibold [&::-webkit-details-marker]:hidden", onInk ? "bg-white/12 text-white" : "bg-muted text-foreground")}>
        <span aria-hidden className="grid size-8 place-items-center rounded-full bg-[#f59e0b] text-white"><UserRound className="size-4" /></span>
        {alias ? <>You play as {alias}</> : "How your game name works"}
      </summary>
      <div className="mt-2 max-w-sm rounded-2xl border border-border bg-card p-4 text-muted-foreground shadow-lg sm:absolute sm:right-0 sm:z-10 sm:w-80">
        <p className="leading-6">Your game name belongs to this browser. It doesn&apos;t say who you are; another device gets its own game name.</p>
        {onLeave ? (
          <button type="button" onClick={onLeave} className="mt-2 min-h-11 font-semibold text-primary hover:text-primary/80">
            Forget my games on this phone
          </button>
        ) : null}
      </div>
    </details>
  );
}
