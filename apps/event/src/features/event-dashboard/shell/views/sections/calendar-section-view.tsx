"use client";

import { useEffect, useMemo, useState } from "react";
import { useInvalidate, useResource } from "@prism/portal-query";
import { visibleRange, type VisibleRange } from "@prism/ui/calendar-views";
import { manilaDateKey } from "@prism/ui/format-date";
import type { PrismPmcmCalendarItem } from "@prism/types";
import { calendarWindow, pmcmCalendar, toCalendarEntries } from "@/features/pmcm-overview";
import { EventCalendarWorkspace } from "./event-calendar-workspace";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";
import { LoadingState } from "@prism/ui/components/loading-state";
import { ErrorState } from "@prism/ui/components/error-state";
import { errorText } from "@prism/ui/error-text";

export function EventDashboardCalendarSectionView() {
  const { navigateEvent, events } = useEventDashboardLoadedRouteViewModel();
  const [range, setRange] = useState<VisibleRange>(() => visibleRange("month", manilaDateKey()));
  const window = useMemo(() => calendarWindow(range), [range]);
  const calendar = useResource(pmcmCalendar, window);
  const invalidate = useInvalidate();
  const [loaded, setLoaded] = useState<PrismPmcmCalendarItem[]>([]);
  useEffect(() => {
    if (calendar.data) setLoaded(calendar.data.items);
  }, [calendar.data]);
  const items = useMemo(() => toCalendarEntries(loaded), [loaded]);

  return (
    <div className="space-y-3">
      {calendar.status === "error" ? (
        <ErrorState framed title="Couldn't load these dates" description={errorText(calendar.error, "Try again in a moment.")} onRetry={() => void invalidate(pmcmCalendar, window)} />
      ) : null}
      {calendar.status === "pending" ? <LoadingState label="Loading dates…" shape="list" /> : null}
      <EventCalendarWorkspace
        items={items}
        events={events}
        onRangeChange={(next) => setRange((current) => (current.from === next.from && current.to === next.to ? current : next))}
        onOpenItem={(item) => navigateEvent(item.eventId, item.target)}
      />
    </div>
  );
}
