"use client";

import { useResource } from "@prism/portal-query";
import { addDays } from "@prism/ui/calendar-views";
import { manilaDateKey } from "@prism/ui/format-date";
import type { PrismPmcmCalendarItem, PrismPmcmClientActivity, PrismPmcmEventAttention } from "@prism/types";
import { pmcmCalendar, pmcmClientActivity, pmcmOneEventAttention } from "../data/pmcm-overview-resources";
import { eventComingUp } from "../model/event-overview-glance";

const COMING_UP_DAYS = 30;

export type EventOverviewGlance = {
  todayKey: string;
  attention?: PrismPmcmEventAttention | null;
  clientActivity?: PrismPmcmClientActivity;
  comingUp?: PrismPmcmCalendarItem[];
};

export function useEventOverviewGlance(eventId: string | null): EventOverviewGlance {
  const todayKey = manilaDateKey();
  const attention = useResource(pmcmOneEventAttention, eventId).data;
  const activity = useResource(pmcmClientActivity, eventId).data;
  const calendar = useResource(pmcmCalendar, { from: todayKey, to: addDays(todayKey, COMING_UP_DAYS) }).data;
  return {
    todayKey,
    attention: attention ? attention.items.find((item) => item.eventId === eventId) ?? null : undefined,
    clientActivity: activity,
    comingUp: calendar && eventId ? eventComingUp(calendar.items, eventId) : undefined,
  };
}
