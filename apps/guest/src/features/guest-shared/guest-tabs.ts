"use client";

import { useEffect, useState } from "react";
import { Gamepad2, Ticket } from "lucide-react";
import type { PrismGuestSession } from "@prism/types";
import type { PrismGuestTab } from "@prism/ui";
import { portalHref } from "@prism/ui/portal-path";
import { guestSessionStorage } from "./guest-session-storage";

export type GuestTabKey = "pass" | "games";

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

export function useGuestTabs(current: GuestTabKey): PrismGuestTab[] | undefined {
  const [session, setSession] = useState<PrismGuestSession | null>(null);
  useEffect(() => setSession(guestSessionStorage.read()), []);
  return guestTabs(session, current);
}

export function useGuestGamesHref(): string {
  const [session, setSession] = useState<PrismGuestSession | null>(null);
  useEffect(() => setSession(guestSessionStorage.read()), []);
  return guestGamesHref(session);
}
