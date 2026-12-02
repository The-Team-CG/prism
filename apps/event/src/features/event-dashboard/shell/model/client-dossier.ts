import type { PrismEvent, PrismInquiry, PrismPmcmClientEventFacts } from "@prism/types";
import type { EventClientRecord } from "./event-dashboard-selectors";

const CLOSED_EVENT_STATUSES = ["completed", "cancelled", "closed"];

export function isOpenClientEvent(event: Pick<PrismEvent, "archived" | "status">): boolean {
  return !event.archived && !CLOSED_EVENT_STATUSES.includes(event.status);
}

function isOpenInquiry(inquiry: Pick<PrismInquiry, "status">): boolean {
  return inquiry.status === "new" || inquiry.status === "pending_review" || inquiry.status === "pending";
}

export type ClientYear = { year: string; events: PrismEvent[]; inquiries: PrismInquiry[] };

export type ClientDossierSummary = {
  active: PrismEvent[];
  openInquiries: PrismInquiry[];
  history: ClientYear[];
  figures: { events: number; upcoming: number; completed: number; inquiries: number };
  since: string | null;
};

const yearOf = (date: string | null | undefined) => (date && /^\d{4}/.test(date) ? date.slice(0, 4) : "Undated");

export function summarizeClientDossier(client: Pick<EventClientRecord, "events" | "inquiries">, todayKey: string): ClientDossierSummary {
  const active = client.events.filter(isOpenClientEvent).sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const openInquiries = client.inquiries.filter(isOpenInquiry).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const activeIds = new Set(active.map((event) => event.id));
  const openIds = new Set(openInquiries.map((inquiry) => inquiry.id));
  const years = new Map<string, ClientYear>();
  const bucket = (year: string) => {
    const entry = years.get(year) ?? { year, events: [], inquiries: [] };
    years.set(year, entry);
    return entry;
  };
  for (const event of client.events) if (!activeIds.has(event.id)) bucket(yearOf(event.eventDate)).events.push(event);
  for (const inquiry of client.inquiries) if (!openIds.has(inquiry.id)) bucket(yearOf(inquiry.eventDate)).inquiries.push(inquiry);
  for (const year of years.values()) {
    year.events.sort((a, b) => b.eventDate.localeCompare(a.eventDate));
    year.inquiries.sort((a, b) => (b.eventDate ?? "").localeCompare(a.eventDate ?? ""));
  }
  const history = [...years.values()].sort((a, b) => (a.year === "Undated" ? 1 : b.year === "Undated" ? -1 : b.year.localeCompare(a.year)));
  const dates = [...client.inquiries.map((inquiry) => inquiry.createdAt), ...client.events.map((event) => event.eventDate)].filter(Boolean).sort();
  return {
    active,
    openInquiries,
    history,
    figures: {
      events: client.events.length,
      upcoming: active.filter((event) => event.eventDate.slice(0, 10) >= todayKey).length,
      completed: client.events.filter((event) => !isOpenClientEvent(event) && event.status !== "cancelled").length,
      inquiries: client.inquiries.length,
    },
    since: dates[0] ?? null,
  };
}

export type ClientLifetime = {
  billed: number;
  averageRating: number | null;
  ratings: number;
  lastActiveAt: string | null;
};

export function clientLifetime(eventIds: readonly string[], facts: ReadonlyArray<PrismPmcmClientEventFacts> | undefined): ClientLifetime | undefined {
  if (!facts) return undefined;
  const ids = new Set(eventIds);
  const mine = facts.filter((fact) => ids.has(fact.eventId));
  const ratings = mine.map((fact) => fact.closeoutRating).filter((rating): rating is number => typeof rating === "number");
  const lastActiveAt = mine.map((fact) => fact.clientLastActiveAt).filter((at): at is string => Boolean(at)).sort().at(-1) ?? null;
  return {
    billed: mine.reduce((sum, fact) => sum + fact.billed, 0),
    averageRating: ratings.length ? Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10 : null,
    ratings: ratings.length,
    lastActiveAt,
  };
}
