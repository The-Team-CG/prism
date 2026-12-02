"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Music2 } from "lucide-react";
import { spotifyPlaylistLinks } from "@prism/types";
import { Button } from "./components/ui/button";

/** "off": no player loaded. "shown"/"hidden": the player is loaded and keeps playing whether or not its panel shows. */
type MusicState = "off" | "shown" | "hidden";

const CONTROL_ID = "spotify-music-control";
const MusicContext = createContext<{ state: MusicState; toggle: () => void } | null>(null);

export function SpotifyMusicControl() {
  const music = useContext(MusicContext);
  if (!music) return null;
  const label = music.state === "shown" ? "Hide music" : music.state === "hidden" ? "Show music" : "Music";
  return (
    <Button id={CONTROL_ID} type="button" variant="ghost" size="sm" aria-label={label} aria-expanded={music.state === "shown"} aria-controls={music.state === "off" ? undefined : "spotify-playlist"} onClick={music.toggle}>
      <span className="relative inline-flex">
        <Music2 aria-hidden="true" />
        {music.state === "hidden" ? <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-primary" /> : null}
      </span>
      <span className="hidden sm:inline">{label}</span>
    </Button>
  );
}

/**
 * The dashboard's music panel. Once opened, the Spotify player stays loaded while the panel is hidden, so music keeps
 * playing as people work; Stop unloads it.
 */
export function SpotifyMusic({ playlistUrl, children }: { playlistUrl?: string; children: ReactNode }) {
  const [state, setState] = useState<MusicState>("off");
  const links = spotifyPlaylistLinks(playlistUrl);
  if (!links) return children;

  const toggle = () => setState((current) => (current === "shown" ? "hidden" : "shown"));
  const stop = () => {
    setState("off");
    document.getElementById(CONTROL_ID)?.focus();
  };

  return (
    <MusicContext.Provider value={{ state, toggle }}>
      <div className={state === "shown" ? "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]" : undefined}>
        {state !== "off" ? (
          <aside aria-label="Music" id="spotify-playlist" hidden={state === "hidden"} className="order-2 border-b border-border bg-card p-4 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-l">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Music</h2>
              <Button type="button" variant="ghost" size="sm" onClick={stop}>Stop</Button>
            </div>
            <div className="mt-3 flex flex-col gap-3">
              <iframe title="Spotify playlist" src={links.embed} width="100%" height="352" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" className="rounded-md border-0" />
              <a href={links.playlist} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary underline-offset-4 hover:underline">Open in Spotify <span className="sr-only">(opens in a new tab)</span></a>
            </div>
          </aside>
        ) : null}
        <div className="min-w-0 lg:order-1">{children}</div>
      </div>
    </MusicContext.Provider>
  );
}
