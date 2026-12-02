"use client";

import { PrismGuestShell } from "@prism/ui";
import { useGuestTabs } from "@/features/guest-shared/guest-tabs";
import { GameIdentityHelp } from "../../lobby/views/event-game-lobby-view";
import { useEventGamePinJoinViewModel } from "../view-models/use-event-game-pin-join-view-model";
import { HostGamePinPanel } from "./host-game-pin-panel";

/** The host's game on the big screen: the ink PIN panel, and the event's own games one tap away. */
export function EventGamePinJoinView({ expectedEventSlug }: { expectedEventSlug?: string }) {
  const vm = useEventGamePinJoinViewModel(expectedEventSlug);
  const tabs = useGuestTabs("games");

  return (
    <PrismGuestShell
      eventName="Join the host's game"
      tabs={tabs}
      layout="narrow"
      lead={<h1 className="sr-only">Join the host&apos;s game</h1>}
    >
      <div className="grid gap-4">
        <HostGamePinPanel expectedEventSlug={expectedEventSlug} />
        {expectedEventSlug ? (
          <a className="inline-flex min-h-11 items-center justify-center px-1 text-sm font-semibold text-primary hover:text-primary/80" href={`/games/events/${encodeURIComponent(expectedEventSlug)}`}>
            Games to play on your own
          </a>
        ) : null}
        <div className="justify-self-center">
          <GameIdentityHelp alias={vm.currentSession?.currentSessionId ? vm.participantAlias : null} onLeave={vm.currentSession?.currentSessionId ? vm.clearSavedSession : undefined} />
        </div>
      </div>
    </PrismGuestShell>
  );
}
