"use client";
import Link from "next/link";
import { CalendarClock, PartyPopper, X } from "lucide-react";
import { formatPortalTime } from "@prism/ui/format-date";
import { AgendaList } from "@prism/ui/event-cards";
import { PrismPanel } from "@prism/ui/page-blocks";

/** Said once, on the first visit after the event moves to a new stage. */
export function OverviewStageBanner({ message, onDismiss }: { message: string | null; onDismiss: () => void }) {
  if (!message) return null;
  return (
    <div role="status" className="flex items-center gap-3 rounded-xl border border-success/30 bg-success-soft px-4 py-3 text-sm text-foreground">
      <PartyPopper aria-hidden className="size-4 shrink-0 text-success" />
      <p className="min-w-0 flex-1 font-medium">{message}</p>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}

/** `allDay` lines (the event day, a cutoff) are dates without a time. */
export type ComingUpLine = { id: string; label: string; at: string | null; href?: string; allDay?: boolean; note?: string };

/** The event's next dated steps on calendar leaves, soonest first: payments due, reviews, the venue visit. */
export function OverviewComingUp({ lines }: { lines: ComingUpLine[] }) {
  const items = lines.map((line) => ({ id: line.id, title: line.label, date: line.at, detail: [line.at && !line.allDay && line.at.includes("T") ? formatPortalTime(line.at) : null, line.note].filter(Boolean).join(" · ") || undefined, href: line.href }));
  return (
    <PrismPanel id="overview-coming-up" title="Coming up" icon={CalendarClock}>
      {items.length === 0
        ? <p className="text-sm text-muted-foreground">Nothing dated yet. Dates appear here as PMCM sets them.</p>
        : <AgendaList items={items} link={Link} />}
    </PrismPanel>
  );
}
