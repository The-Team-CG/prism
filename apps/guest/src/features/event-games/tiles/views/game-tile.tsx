"use client";

import type { LucideIcon } from "lucide-react";
import {
  BarChart3, Cloud, Grid3x3, Image, MessageCircleQuestion, MessagesSquare, Play, Presentation, RotateCw, Scale, ScanSearch,
  Sparkles, Split, Type, Users,
} from "lucide-react";
import type { PrismEventGameSummary } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { cn } from "@/app/components/ui/utils";
import { gameLook, MARK_COLOURS, type GameLookIcon } from "../model/game-look";

const ICONS: Record<GameLookIcon, LucideIcon> = {
  word: Type, trivia: Sparkles, bingo: Grid3x3, picture: Image, wheel: RotateCw, choice: Split, team: Users, split: MessagesSquare,
  rather: Scale, spot: ScanSearch, poll: BarChart3, cloud: Cloud, qa: MessageCircleQuestion, deck: Presentation,
};

/** The game's icon on its mark colour. */
export function GameIcon({ kind, className }: { kind: PrismEventGameSummary["kind"]; className?: string }) {
  const look = gameLook(kind);
  const Icon = ICONS[look.icon];
  return (
    <span aria-hidden className={cn("grid size-12 shrink-0 place-items-center rounded-2xl text-white", className)} style={{ backgroundColor: MARK_COLOURS[look.colour] }}>
      <Icon className="size-6" />
    </span>
  );
}

/**
 * One game to play on your own: its icon in the family's mark colour, its title, what kind of game it is, and Play.
 * `filled` marks the first Play in a list, so a page keeps one filled action. A row on a phone, a tall card from a
 * tablet up; `row` keeps it a row everywhere, for a narrow column.
 */
export function GameTile({ game, filled, busy, row = false, onPlay }: {
  game: PrismEventGameSummary;
  filled: boolean;
  busy: boolean;
  row?: boolean;
  onPlay: () => void;
}) {
  const look = gameLook(game.kind);
  const card = row ? "" : "sm:min-h-56 sm:flex-col sm:items-start sm:gap-3 sm:p-5";
  return (
    <li className={cn("flex items-center gap-3 rounded-3xl border border-border bg-card p-3.5 shadow-[0_1px_0_var(--border),0_10px_30px_rgba(40,10,30,0.06)]", card)}>
      <GameIcon kind={game.kind} className={cn("size-11 rounded-xl", !row && "sm:size-12 sm:rounded-2xl")} />
      <div className={cn("min-w-0 flex-1", !row && "sm:mt-auto sm:flex-none sm:self-stretch")}>
        <h3 className={cn("truncate font-heading text-base font-semibold leading-tight tracking-tight text-foreground", !row && "sm:whitespace-normal sm:text-xl")}>{game.title}</h3>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">{game.description || `${look.label} · on your own`}</p>
      </div>
      <Button
        type="button"
        variant={filled ? "default" : "outline"}
        className={cn("h-11 shrink-0 rounded-xl px-4 font-semibold", !row && "sm:px-5")}
        disabled={busy}
        onClick={onPlay}
      >
        <Play className="size-4" aria-hidden />Play
      </Button>
    </li>
  );
}
