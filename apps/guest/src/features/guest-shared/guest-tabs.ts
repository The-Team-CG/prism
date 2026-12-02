"use client";

import { useEffect, useState } from "react";
import { Gamepad2, Ticket } from "lucide-react";
import type { PrismGuestSession } from "@prism/types";
import type { PrismGuestTab } from "@prism/ui";
import { portalHref } from "@prism/ui/portal-path";
import { guestSessionStorage } from "./guest-session-storage";

export type GuestTabKey = "pass" | "games";

/** Where the Games tab leads: the event's own lobby when PMCM has opened one, otherwise the host's PIN. */
export function guestGamesHref(session: Pick<PrismGuestSession, "gamesLobbySlug"> | null): string {
  return session?.gamesLobbySlug ? portalHref(`/games/events/${encodeURIComponent(session.gamesLobbySlug)}`) : portalHref("/games/join");
}

export function guestTabs(session: PrismGuestSession | null, current: GuestTabKey): PrismGuestTab[] | undefined {
  if (!session) return undefined;
  return [
    { href: portalHref("/dashboard"), label: "Pass", icon: Ticket, current: current === "pass" },
    { href: guestGamesHref(session), label: "Games", icon: Gamepad2, current: current === "games" },
  ];
}

/** The guest's tabs, only while a pass is open on this device; game links opened without a pass show none. */
export function useGuestTabs(current: GuestTabKey): PrismGuestTab[] | undefined {
  const [session, setSession] = useState<PrismGuestSession | null>(null);
  useEffect(() => setSession(guestSessionStorage.read()), []);
  return guestTabs(session, current);
}

/** Where leaving a game goes: the event's games when this device has a pass with a lobby, otherwise the PIN screen. */
export function useGuestGamesHref(): string {
  const [session, setSession] = useState<PrismGuestSession | null>(null);
  useEffect(() => setSession(guestSessionStorage.read()), []);
  return guestGamesHref(session);
}
