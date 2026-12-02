import { cn } from "../utils";

export interface GameStandingEntry {
  rank: number;
  label: string;
  score: number;
  teamLabel?: string;
}

export interface GameStandingsProps {
  entries: readonly GameStandingEntry[];
  size?: "phone" | "stage";
  /** The viewer's own label, highlighted so they can find themselves. */
  highlightLabel?: string | null;
  /** How many places to show; the viewer's own row is always kept. */
  limit?: number;
  /** A phone list laid on the ink game screen rather than a light page. */
  onInk?: boolean;
}

const PODIUM = ["bg-[#f2b134] text-[var(--prism-ink)]", "bg-[#cfd4dc] text-[var(--prism-ink)]", "bg-[#d98c5f] text-white"];

function visibleEntries(entries: readonly GameStandingEntry[], limit: number, highlightLabel?: string | null) {
  const top = entries.slice(0, limit);
  const own = highlightLabel ? entries.find((entry) => entry.label === highlightLabel) : undefined;
  return own && !top.includes(own) ? [...top, own] : top;
}

function RankBadge({ rank, stage, onInk }: { rank: number; stage: boolean; onInk: boolean }) {
  const fallback = stage || onInk ? "bg-white/15" : "bg-muted";
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full font-bold tabular-nums", stage ? "size-14" : "size-8 text-sm", PODIUM[rank - 1] ?? fallback)}>
      {rank}
    </span>
  );
}

/** The row on the room screen, on ink, or on a card, with the guest's own row ringed. */
function standingRowStyle(stage: boolean, onInk: boolean, own: boolean): string {
  if (stage) return cn("bg-white/10 px-6 py-4", own && "ring-2 ring-white");
  if (onInk) return cn("bg-white/10 px-3 py-2.5", own && "bg-[#fff6d6] text-[var(--prism-ink)] ring-2 ring-[#f5cf55]");
  return cn("border border-border bg-card px-3 py-2.5", own && "border-primary bg-primary-soft");
}

/** The entry's team, when it differs from its name; light on a dark row. */
function TeamLabel({ entry, dark }: { entry: GameStandingEntry; dark: boolean }) {
  if (!entry.teamLabel || entry.teamLabel === entry.label) return null;
  return <span className={cn("ml-2 font-normal", dark ? "text-white/60" : "text-muted-foreground")}>{entry.teamLabel}</span>;
}

function StandingRow({ entry, stage, own, onInk }: { entry: GameStandingEntry; stage: boolean; own: boolean; onInk: boolean }) {
  const darkRow = stage || (onInk && !own);
  return (
    <li className={cn("flex items-center gap-3 rounded-2xl", standingRowStyle(stage, onInk, own))}>
      <RankBadge rank={entry.rank} stage={stage} onInk={onInk && !own} />
      <span className="min-w-0 flex-1 truncate font-semibold">
        {own && !stage ? "You" : entry.label}
        <TeamLabel entry={entry} dark={darkRow} />
      </span>
      <span className="shrink-0 font-bold tabular-nums">{entry.score}</span>
    </li>
  );
}

/** Ranked standings with a podium for the top three, for phones and the room screen. */
export function GameStandings({ entries, size = "phone", highlightLabel, limit = 5, onInk = false }: GameStandingsProps) {
  const stage = size === "stage";
  return (
    <ol className={cn("grid", stage ? "gap-3 text-3xl" : "gap-2 text-base")}>
      {visibleEntries(entries, limit, highlightLabel).map((entry) => (
        <StandingRow key={`${entry.rank}-${entry.label}`} entry={entry} stage={stage} own={entry.label === highlightLabel} onInk={onInk} />
      ))}
    </ol>
  );
}
