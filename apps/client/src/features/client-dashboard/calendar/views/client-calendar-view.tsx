"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { derivePrismLifecycleStage, type PrismEvent } from "@prism/types";
import { manilaDateKey } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { EventCover, StageTrack } from "@prism/ui/event-cards";
import { formatPeso } from "@prism/ui/payment-track";
import { PortalCalendar, type PortalCalendarCoverSize, type PortalCalendarFact } from "@prism/ui/portal-calendar";
import { dashboardHref, formatStatusLabel, useClientWorkspace } from "../../workspace/shared";
import type { ClientDashboardRoute } from "../../workspace/model/client-dashboard-types";
import { EmptyState } from "@prism/ui/components/empty-state";
import { useEventCoverUrl } from "../../events/view-models/use-event-cover-url";
import { buildClientCalendarItems, type ClientCalendarItem, type ClientCalendarItemKind } from "../model/client-calendar-items";

const KIND: Record<ClientCalendarItemKind, { label: string; chip: string; dot: string; route: ClientDashboardRoute; action: string }> = {
  event: { label: "Event day", chip: "bg-primary/10 text-primary hover:bg-primary/15", dot: "bg-primary", route: "overview", action: "Open event" },
  payment: { label: "Payment", chip: "bg-attention-soft text-attention hover:bg-attention/15", dot: "bg-attention", route: "billing", action: "Open billing" },
  visit: { label: "Site visit", chip: "bg-info-soft text-info hover:bg-info/15", dot: "bg-info", route: "overview", action: "Open event" },
  change_cutoff: { label: "Changes close", chip: "bg-muted text-foreground hover:bg-muted/80", dot: "bg-muted-foreground", route: "changes", action: "Request a change" },
};

type CoverEvent = Pick<PrismEvent, "id" | "eventType" | "coverObjectId">;

function itemHref(item: ClientCalendarItem) {
  return dashboardHref(KIND[item.kind].route, item.eventId);
}

function paymentFacts(item: ClientCalendarItem): PortalCalendarFact[] {
  return [
    ...(item.amount !== undefined ? [{ label: "Amount", value: formatPeso(item.amount) }] : []),
    ...(item.remaining && item.status !== "paid" ? [{ label: "Still to pay", value: formatPeso(item.remaining) }] : []),
    { label: "Status", value: item.look?.label ?? formatStatusLabel(item.status) },
  ];
}

function itemFacts(item: ClientCalendarItem, venue: string | undefined): PortalCalendarFact[] {
  if (item.kind === "payment") return paymentFacts(item);
  if (item.kind === "change_cutoff") return [{ label: "After this day", value: "A change needs PMCM to approve an exception" }];
  return [{ label: "Status", value: formatStatusLabel(item.status) }, ...(item.kind === "event" && venue ? [{ label: "Venue", value: venue }] : [])];
}

function ClientEventCover({ event, size }: { event: CoverEvent; size: PortalCalendarCoverSize }) {
  const imageUrl = useEventCoverUrl(event.id, event.coverObjectId);
  return <EventCover eventType={event.eventType} imageUrl={imageUrl} small={size === "strip"} />;
}

export function ClientCalendarView() {
  const { state, events } = useClientWorkspace();
  const today = manilaDateKey();
  const items = useMemo(() => (state ? buildClientCalendarItems(state, events) : []), [events, state]);
  const byId = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  if (!state) return null;
  if (items.length === 0) {
    return <EmptyState framed icon={CalendarDays} title="Nothing scheduled yet" description="Event dates, payment due dates, change deadlines and site visits appear here once they're set." />;
  }

  const upcoming = items.filter((item) => item.date >= today);
  const cover = (item: ClientCalendarItem, size: PortalCalendarCoverSize) => {
    const event = byId.get(item.eventId);
    return event ? <ClientEventCover event={event} size={size} /> : null;
  };

  return (
    <PortalCalendar
      items={items}
      kinds={KIND}
      today={today}
      syncUrl
      initialDate={upcoming[0]?.date ?? today}
      cover={cover}
      detail={{
        facts: (item) => itemFacts(item, byId.get(item.eventId)?.venue),
        body: (item) => {
          const event = item.kind === "event" ? byId.get(item.eventId) : undefined;
          return event ? <StageTrack stage={derivePrismLifecycleStage(event)} /> : null;
        },
        action: (item) => <Button asChild><Link href={itemHref(item)}>{KIND[item.kind].action}</Link></Button>,
      }}
    />
  );
}
