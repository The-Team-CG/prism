"use client";

import Link from "next/link";
import { CalendarClock } from "lucide-react";
import type { PrismPmcmCalendarItem } from "@prism/types";
import { AgendaList } from "@prism/ui/event-cards";
import { PrismPanel } from "@prism/ui/page-blocks";
import { PMCM_CALENDAR_KINDS, toCalendarEntries } from "@/features/pmcm-overview";
import { eventWorkspaceHref } from "../../model/event-dashboard-routing";

/** The event's dated work for the next 30 days on calendar leaves: visits, quote deadlines, payments, supplier arrivals. */
export function OverviewComingUp({ eventId, items, todayKey }: { eventId: string; items?: PrismPmcmCalendarItem[]; todayKey: string }) {
  const entries = toCalendarEntries(items ?? [], todayKey);
  const agenda = entries.map((entry) => {
    const kind = entry.look?.label ?? PMCM_CALENDAR_KINDS[entry.kind as keyof typeof PMCM_CALENDAR_KINDS].label;
    return {
      id: entry.id,
      title: entry.title,
      detail: entry.startTime ? `${kind} · ${entry.startTime}` : kind,
      date: entry.date,
      href: entry.target === "overview" ? undefined : eventWorkspaceHref(eventId, entry.target),
    };
  });
  return (
    <PrismPanel id="overview-coming-up" title="Coming up" icon={CalendarClock} aside={<Link href="/dashboard/calendar" className="font-medium text-primary hover:underline">Calendar</Link>}>
      {items === undefined ? <p className="text-sm text-muted-foreground">Loading the next 30 days…</p> : null}
      {items?.length === 0 ? <p className="text-sm text-muted-foreground">Nothing dated in the next 30 days.</p> : null}
      {agenda.length > 0 ? <AgendaList items={agenda} link={Link} /> : null}
    </PrismPanel>
  );
}
