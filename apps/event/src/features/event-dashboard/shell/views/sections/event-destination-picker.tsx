"use client";

import { useMemo, useState } from "react";
import { CalendarDays, Search, SearchX } from "lucide-react";
import { formatPortalDate, manilaDateKey } from "@prism/ui/format-date";
import { EventCardGrid, EventCover } from "@prism/ui/event-cards";
import { FileEventCard, type FileTally } from "@prism/ui/file-library";
import { PRISM_LIFECYCLE_STAGES, PRISM_LIFECYCLE_STAGE_LABELS, derivePrismLifecycleStage, type PrismEvent, type PrismLifecycleStage } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { EmptyState } from "@prism/ui/components/empty-state";
import { Input } from "@prism/ui/components/input";
import { SegmentedControl, type SegmentedOption } from "@/features/pmcm-kit";
import { useEventCoverUrl } from "@/features/pmcm-overview";
import { eventWorkspaceHref, type DetailTab } from "../../model/event-dashboard-routing";

type PickerEvent = Pick<PrismEvent, "id" | "eventName" | "clientName" | "eventDate" | "status" | "archived" | "actualEndedAt" | "clientPortalStatus" | "proposalClientStatus"> & Partial<Pick<PrismEvent, "eventType" | "coverObjectId">>;

const isFinished = (event: PickerEvent) => derivePrismLifecycleStage(event) === "closure_archive";

const PAGE_SIZE = 10;

export function orderPickerEvents<Event extends PickerEvent>(events: Event[]): Event[] {
  const byDate = (a: Event, b: Event) => (a.eventDate ?? "").localeCompare(b.eventDate ?? "");
  const active = events.filter((event) => !isFinished(event)).sort(byDate);
  const finished = events.filter(isFinished).sort((a, b) => byDate(b, a));
  return [...active, ...finished];
}

function matchesQuery(event: PickerEvent, query: string) {
  const text = `${event.eventName} ${event.clientName ?? ""}`.toLowerCase();
  return text.includes(query.trim().toLowerCase());
}

function PickerCard({ event, actionLabel, tab, todayKey, onOpenEvent, tally }: {
  event: PickerEvent;
  actionLabel: string;
  tab: DetailTab;
  todayKey: string;
  onOpenEvent: (eventId: string) => void;
  tally: FileTally | null;
}) {
  const coverUrl = useEventCoverUrl(event.id, event.coverObjectId);
  const stage = derivePrismLifecycleStage(event);
  return (
    <FileEventCard
      cover={<EventCover eventType={event.eventType} imageUrl={coverUrl} />}
      date={event.eventDate ?? null}
      title={event.eventName}
      titleLabel={`${actionLabel}: ${event.eventName}`}
      href={eventWorkspaceHref(event.id, tab)}
      onNavigate={() => onOpenEvent(event.id)}
      details={[event.clientName || "—", formatPortalDate(event.eventDate, "—")].join(" · ")}
      todayKey={todayKey}
      finished={stage === "closure_archive"}
      stage={stage}
      tally={tally}
    />
  );
}

export function EventDestinationPicker({
  events,
  description,
  actionLabel,
  tab,
  onOpenEvent,
  rowTally,
}: {
  events: PickerEvent[];
  description: string;
  actionLabel: string;
  tab: DetailTab;
  onOpenEvent: (eventId: string) => void;
  rowTally?: (event: PickerEvent) => FileTally | null;
}) {
  const todayKey = manilaDateKey();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<"all" | PrismLifecycleStage>("all");
  const [visible, setVisible] = useState(PAGE_SIZE);

  const stageOptions = useMemo<SegmentedOption[]>(() => {
    const counts = new Map<PrismLifecycleStage, number>();
    for (const event of events) {
      const current = derivePrismLifecycleStage(event);
      counts.set(current, (counts.get(current) ?? 0) + 1);
    }
    return [
      { value: "all", label: "All", count: events.length },
      ...PRISM_LIFECYCLE_STAGES.filter((item) => counts.has(item)).map((item) => ({
        value: item,
        label: PRISM_LIFECYCLE_STAGE_LABELS[item],
        count: counts.get(item),
      })),
    ];
  }, [events]);

  const rows = orderPickerEvents(events).filter(
    (event) => matchesQuery(event, query) && (stage === "all" || derivePrismLifecycleStage(event) === stage),
  );
  const shown = rows.slice(0, visible);
  const hasEvents = events.length > 0;

  return (
    <section aria-labelledby="event-destination-picker-title" className="grid min-w-0 gap-4">
      <div className="grid gap-1">
        <h2 id="event-destination-picker-title" className="text-lg font-semibold text-foreground">Choose an event</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      {hasEvents ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl label="Filter events by stage" options={stageOptions} value={stage} onChange={(value) => { setStage(value as "all" | PrismLifecycleStage); setVisible(PAGE_SIZE); }} />
          <label className="relative w-full max-w-72">
            <span className="sr-only">Find an event or client</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); setVisible(PAGE_SIZE); }}
              placeholder="Find an event or client"
              className="pl-9"
            />
          </label>
        </div>
      ) : null}

      {!hasEvents || rows.length === 0 ? (
        hasEvents ? (
          <EmptyState
            icon={SearchX}
            title="No events match"
            description="Search by event or client name, or show every stage."
            action={<Button type="button" variant="outline" size="sm" onClick={() => { setQuery(""); setStage("all"); setVisible(PAGE_SIZE); }}>Clear filters</Button>}
          />
        ) : (
          <EmptyState icon={CalendarDays} title="No active events yet" description="An event opens here once PMCM accepts its inquiry and the client signs the conforme." />
        )
      ) : (
        <>
          <p role="status" className="text-xs text-muted-foreground">
            Showing {shown.length} of {rows.length} event{rows.length === 1 ? "" : "s"}
          </p>
          <EventCardGrid>
            {shown.map((event) => (
              <PickerCard key={event.id} event={event} actionLabel={actionLabel} tab={tab} todayKey={todayKey} onOpenEvent={onOpenEvent} tally={rowTally?.(event) ?? null} />
            ))}
          </EventCardGrid>
          {rows.length > visible ? (
            <Button variant="outline" className="justify-self-center" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
              Show more
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
