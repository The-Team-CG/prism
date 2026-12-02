import {
  CalendarClock,
  CalendarDays,
  ClipboardList,
  FileSignature,
  FileText,
  Home,
  LayoutGrid,
  MapPinned,
  MessageSquareText,
  PackageCheck,
  PenLine,
  ShieldCheck,
  Bell,
  TicketCheck,
  UserRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react";

import type { ClientDashboardRoute, ClientPortalView, ClientSidebarLink, ClientSidebarNavItem, ClientSidebarSubItem, DetailTab } from "./client-dashboard-types";
import type { PrismAccountMenuItem, PrismMobileBar } from "@prism/ui";
import { PRISM_NAV_ICONS } from "@prism/ui/nav-icons";
import { formatPortalDate } from "@prism/ui/format-date";
import type { PrismEvent } from "@prism/types";
import { isPastClientEvent, orderClientEvents } from "../../home/model/client-home-summary";

export const CLIENT_SIDEBAR_ITEMS: ClientSidebarNavItem[] = [
  {
    id: "client-dashboard",
    label: "Home",
    icon: Home,
    section: "Client Portal",
    route: "home",
  },
  {
    id: "my-events",
    label: "Events",
    icon: PRISM_NAV_ICONS.Events,
    section: "Client Portal",
    route: "events",
  },
  {
    id: "calendar",
    label: "Calendar",
    icon: CalendarDays,
    section: "Client Portal",
    route: "calendar",
  },
  {
    id: "messages",
    label: "Messages",
    icon: MessageSquareText,
    section: "Client Portal",
    route: "messages",
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: Bell,
    section: "Client Portal",
    route: "notifications",
  },
  {
    id: "files",
    label: "Files",
    icon: FileText,
    section: "Client Portal",
    route: "files",
  },
  {
    id: "billing-payments",
    label: "Billing & Payments",
    shortLabel: "Billing",
    icon: WalletCards,
    section: "Client Portal",
    route: "billing",
  },
];

/** Account-level entries that only forward into one event's section when the client has a single event. */
const EVENT_OWNED_SIDEBAR_IDS = new Set(["messages", "files", "billing-payments"]);

/**
 * With one event, Messages, Files and Billing would each bounce into that event's own tab, so
 * the portal sidebar keeps Home, Events and Calendar and the event workspace carries the rest.
 */
export function clientPortalSidebarItems(eventCount: number): ClientSidebarNavItem[] {
  return eventCount > 1 ? CLIENT_SIDEBAR_ITEMS : CLIENT_SIDEBAR_ITEMS.filter((item) => !EVENT_OWNED_SIDEBAR_IDS.has(item.id));
}

/**
 * The phone bar outside an event: Home, Events, Calendar and Billing, with messages and notifications in the top bar
 * and files and the upcoming events under More. With one event, the pages that event carries drop out on their own.
 */
export const CLIENT_PORTAL_MOBILE_BAR: PrismMobileBar = {
  tabs: ["client-dashboard", "my-events", "calendar", "billing-payments"],
  header: ["messages", "notifications"],
};

/**
 * The phone bar inside one event: what the client checks most, with the event's messages in the top bar and the rest
 * of the workspace under More. The event switch in the top bar is the way back to all events.
 */
export const CLIENT_EVENT_MOBILE_BAR: PrismMobileBar = {
  tabs: ["event-overview", "event-proposal", "event-billing", "event-floorplan"],
  header: ["event-messages"],
};

/**
 * Before the conforme the client portal is limited (UAT 4.1, 5.3): the client answers the briefing, reviews the
 * proposal and messages PMCM. The rest of the workspace opens once the signed conforme activates the portal.
 */
export const LIMITED_PORTAL_ROUTES: readonly ClientDashboardRoute[] = ["overview", "briefing", "proposal", "conforme", "messages"];

/** Whether an event's portal shows this route; a limited portal shows only the briefing, proposal and conforme pages. */
export function isClientRouteOpen(route: ClientDashboardRoute, event?: Partial<Pick<PrismEvent, "clientPortalStatus">> | null): boolean {
  return event?.clientPortalStatus !== "limited" || LIMITED_PORTAL_ROUTES.includes(route);
}

/** The phone bar inside an event whose portal is still limited to the briefing and proposal. */
export const CLIENT_LIMITED_EVENT_MOBILE_BAR: PrismMobileBar = {
  tabs: ["event-overview", "event-briefing", "event-proposal", "event-conforme"],
  header: ["event-messages"],
};

export const EVENT_WORKSPACE_NAV_ITEMS: ClientSidebarSubItem[] = [
  { id: "event-overview", label: "Overview", route: "overview", requiresEvent: true, eventScoped: true },
  { id: "event-briefing", label: "Briefing", route: "briefing", requiresEvent: true, eventScoped: true },
  { id: "event-proposal", label: "Proposal", route: "proposal", requiresEvent: true, eventScoped: true },
  { id: "event-conforme", label: "Conforme", route: "conforme", requiresEvent: true, eventScoped: true },
  { id: "event-billing", label: "Payments", route: "billing", requiresEvent: true, eventScoped: true },
  { id: "event-floorplan", label: "Floor plan", route: "floorplan", requiresEvent: true, eventScoped: true },
  { id: "event-guests", label: "Guests", route: "guests", requiresEvent: true, eventScoped: true },
  { id: "event-files", label: "Files", route: "documents", requiresEvent: true, eventScoped: true },
  { id: "event-messages", label: "Messages", route: "messages", requiresEvent: true, eventScoped: true },
  { id: "event-closeout", label: "Feedback", route: "summary", requiresEvent: true, eventScoped: true },
];

const EVENT_NAV_ICONS: Record<string, LucideIcon> = {
  "event-overview": LayoutGrid,
  "event-briefing": PRISM_NAV_ICONS.Briefing,
  "event-guests": TicketCheck,
  "event-floorplan": MapPinned,
  "event-proposal": FileSignature,
  "event-conforme": PenLine,
  "event-billing": WalletCards,
  "event-files": FileText,
  "event-messages": MessageSquareText,
  "event-closeout": PackageCheck,
};

/** The proposal, briefing and conforme are one place once the conforme is signed: what the event was agreed on. */
export const AGREED_LABEL = "Proposal & conforme";

type ClientEventNavFacts = Pick<PrismEvent, "actualEndedAt" | "archived"> & Partial<Pick<PrismEvent, "clientPortalStatus" | "eventDate">>;

/**
 * Inside one event the sidebar is that event's workspace, ordered by the client's journey. Before the conforme it is
 * the briefing and proposal, with what opens after the conforme drawn quietly below. After it, the briefing, proposal
 * and conforme are one entry, and Feedback waits quietly under After the event until the event ends. An archived
 * event keeps only its feedback. The event switcher above names the event and leads back to all events.
 */
export function clientEventSidebarItems(eventId?: string, event?: ClientEventNavFacts) {
  const href = (route: ClientDashboardRoute) => (eventId ? dashboardHref(route, eventId) : undefined);
  const item = (id: string, overrides: Partial<{ label: string; shortLabel: string; section: string; quiet: boolean; hint: string }> = {}) => {
    const nav = EVENT_WORKSPACE_NAV_ITEMS.find((entry) => entry.id === id)!;
    return { id: nav.id, label: nav.label, icon: EVENT_NAV_ICONS[nav.id] ?? LayoutGrid, section: "Client Portal", href: href(nav.route), ...overrides };
  };
  if (event?.archived) return [item("event-closeout")];
  if (event?.clientPortalStatus === "limited") {
    const later = { section: "After the conforme", quiet: true };
    return [
      item("event-overview"), item("event-briefing"), item("event-proposal"), item("event-conforme"), item("event-messages"),
      item("event-billing", later), item("event-floorplan", later), item("event-guests", later),
    ];
  }
  const ended = Boolean(event?.actualEndedAt);
  return [
    item("event-overview"),
    item("event-proposal", { label: AGREED_LABEL, shortLabel: "Proposal" }),
    item("event-billing"),
    item("event-floorplan"),
    item("event-guests"),
    item("event-files"),
    item("event-messages"),
    item("event-closeout", { section: "After the event", ...(ended ? {} : { quiet: true, hint: event?.eventDate ? formatPortalDate(event.eventDate).replace(/, \d{4}$/, "") : undefined }) }),
  ];
}

const OPEN_EVENT_NAV_PREFIX = "open-event:";
const OPEN_EVENT_NAV_LIMIT = 4;

/**
 * Outside an event the portal sidebar lists the client's upcoming events, soonest first, so any page
 * is one click from an event and the name clicked is the one the event switcher then shows.
 * The Events page holds the full list, so this stays short.
 */
export function clientOpenEventSidebarItems(events: Pick<PrismEvent, "id" | "eventName" | "eventDate" | "status" | "archived">[]) {
  return orderClientEvents(events.filter((event) => !isPastClientEvent(event)))
    .slice(0, OPEN_EVENT_NAV_LIMIT)
    .map((event) => ({
      id: `${OPEN_EVENT_NAV_PREFIX}${event.id}`,
      label: event.eventName,
      icon: CalendarClock,
      section: "Your events",
      href: dashboardHref("overview", event.id),
    }));
}

/** The event a "Your events" sidebar entry opens. */
export function openEventIdFromNavItem(id: string): string | undefined {
  return id.startsWith(OPEN_EVENT_NAV_PREFIX) ? id.slice(OPEN_EVENT_NAV_PREFIX.length) : undefined;
}

/** The route a portal sidebar entry opens, so the shell can render it as a real link. */
export function clientSidebarLinkHref(id: string, selectedEventId?: string): string | undefined {
  const item = findClientSidebarLink(id);
  if (!item?.route) return undefined;
  if (item.eventScoped && !selectedEventId) return undefined;
  return dashboardHref(item.route, item.eventScoped ? selectedEventId : undefined, portalViewFromLink(item));
}

export function findClientEventNavItem(id: string) {
  return EVENT_WORKSPACE_NAV_ITEMS.find((item) => item.id === id);
}

export const PORTAL_ROUTE_TO_NAV_ITEM: Partial<Record<ClientDashboardRoute, string>> = {
  home: "client-dashboard",
  "shared-floorplans": "my-events",
  // A new event request, and the drafts of one, belong with the events.
  request: "my-events",
  events: "my-events",
  calendar: "calendar",
  files: "files",
  billing: "billing-payments",
  messages: "messages",
  privacy: "privacy-requests",
  account: "account",
  notifications: "notifications",
};

/** Account and Privacy live in the account menu, not the sidebar; the ids match those menu entries. */
export const CLIENT_ACCOUNT_MENU_ITEMS: PrismAccountMenuItem[] = [
  { id: "account", label: "Account", icon: UserRound, href: "/dashboard/account" },
  { id: "privacy-requests", label: "Privacy", icon: ShieldCheck, href: "/dashboard/privacy" },
];

export const EVENT_ROUTE_TO_NAV_ITEM: Partial<Record<ClientDashboardRoute, string>> = {
  overview: "event-overview",
  actions: "event-overview",
  progress: "event-overview",
  guests: "event-guests",
  briefing: "event-briefing",
  floorplan: "event-floorplan",
  proposal: "event-proposal",
  conforme: "event-conforme",
  documents: "event-files",
  billing: "event-billing",
  payments: "event-billing",
  messages: "event-messages",
  files: "event-files",
  changes: "event-overview",
  summary: "event-closeout",
};

/** The event sidebar entry lit for a route; once the conforme is signed the briefing sits under Proposal & conforme. */
export function clientEventActiveNavItem(route: ClientDashboardRoute, event?: Partial<Pick<PrismEvent, "clientPortalStatus">> | null): string {
  if ((route === "briefing" || route === "conforme") && event && event.clientPortalStatus !== "limited") return "event-proposal";
  return EVENT_ROUTE_TO_NAV_ITEM[route] ?? "event-overview";
}

export const ROUTE_TO_DETAIL_TAB: Partial<Record<ClientDashboardRoute, DetailTab>> = {
  overview: "overview",
  actions: "overview",
  progress: "overview",
  guests: "briefing",
  briefing: "briefing",
  proposal: "proposal",
  conforme: "proposal",
  floorplan: "floorplan",
  documents: "documents",
  billing: "billing",
  payments: "billing",
  messages: "activity",
  files: "documents",
  changes: "activity",
  summary: "overview",
};

export const DETAIL_TAB_TO_ROUTE: Record<DetailTab, ClientDashboardRoute> = {
  overview: "overview",
  activity: "messages",
  briefing: "briefing",
  proposal: "proposal",
  floorplan: "floorplan",
  documents: "documents",
  billing: "billing",
};

export const CLIENT_PORTAL_VIEW_HREFS: Record<ClientPortalView, string> = {
  "dashboard-overview": "/dashboard",
  "dashboard-upcoming-events": "/dashboard/events/upcoming",
  "events-all": "/dashboard/events",
  "events-upcoming": "/dashboard/events/upcoming",
  "events-in-planning": "/dashboard/events/in-planning",
  "events-completed": "/dashboard/events/completed",
  "events-cancelled": "/dashboard/events/cancelled",
  "events-draft-requests": "/dashboard/events/draft-requests",
  "calendar-event-dates": "/dashboard/calendar/event-dates",
  "calendar-meetings": "/dashboard/calendar/meetings",
  "calendar-deadlines": "/dashboard/calendar/deadlines",
  "calendar-payment-due-dates": "/dashboard/calendar/payment-due-dates",
  "files-all": "/dashboard/files",
  "files-contracts": "/dashboard/files/contracts",
  "files-quotations": "/dashboard/files/quotations",
  "files-invoices-receipts": "/dashboard/files/invoices-receipts",
  "files-event-layouts": "/dashboard/files/event-layouts",
  "billing-overview": "/dashboard/billing",
};

export const CLIENT_PORTAL_VIEW_META: Record<ClientPortalView, { title: string; description: string }> = {
  "dashboard-overview": { title: "Home", description: "Your events and the decisions that need your attention." },
  "dashboard-upcoming-events": { title: "Upcoming events", description: "Confirmed PMCM events that still need planning attention." },
  "events-all": { title: "All events", description: "Your confirmed PMCM event workspaces." },
  "events-upcoming": { title: "Upcoming events", description: "Events that are still ahead on the calendar." },
  "events-in-planning": { title: "In planning", description: "Events currently moving through PMCM planning." },
  "events-completed": { title: "Completed events", description: "Finished PMCM events in your client history." },
  "events-cancelled": { title: "Cancelled events", description: "Cancelled or stopped event workspaces." },
  "events-draft-requests": { title: "Draft requests", description: "Start or review event requests before PMCM activates a workspace." },
  "calendar-event-dates": { title: "Event dates", description: "Confirmed event dates across your client portal." },
  "calendar-meetings": { title: "Site visits", description: "Ocular visits PMCM has scheduled with you." },
  "calendar-deadlines": { title: "Due dates", description: "Payment due dates PMCM has set for your events." },
  "calendar-payment-due-dates": { title: "Payment due dates", description: "Payment milestones across active events." },
  "files-all": { title: "Files", description: "Every file for your events, and what PMCM still needs from you." },
  "files-contracts": { title: "Contracts", description: "Conforme, MOA, NDA, and other contract files." },
  "files-quotations": { title: "Quotations", description: "Client-facing quotation files and references." },
  "files-invoices-receipts": { title: "Invoices / Receipts", description: "Invoices, billing statements, receipts, and payment proof." },
  "files-event-layouts": { title: "Event layouts", description: "Official layouts and client-safe floor plan files." },
  "billing-overview": { title: "Billing & Payments", description: "What is due now, what you paid, and each event's next payment." },
};

function isPortalChromeView(portalView: ClientPortalView) {
  return (
    !portalView.startsWith("events-") &&
    !portalView.startsWith("dashboard-") &&
    !portalView.startsWith("files-") &&
    !portalView.startsWith("calendar-")
  );
}

export function sidebarActiveItemId(
  route: ClientDashboardRoute,
  eventScoped: boolean,
  portalView?: ClientPortalView,
) {
  if (eventScoped) return "my-events";
  if (portalView && isPortalChromeView(portalView)) return portalView;
  return activeNavItemId(route, false);
}

const PORTAL_HREFS: Partial<Record<ClientDashboardRoute, string>> = {
  home: "/dashboard",
  "shared-floorplans": "/dashboard/shared-floorplans",
  request: "/dashboard/request",
  events: "/dashboard/events",
  calendar: "/dashboard/calendar",
  messages: "/dashboard/messages",
  files: "/dashboard/files",
  billing: "/dashboard/billing",
  privacy: "/dashboard/privacy",
  account: "/dashboard/account",
  notifications: "/dashboard/notifications",
};

const EVENT_PATH_SEGMENT: Partial<Record<ClientDashboardRoute, string>> = {
  floorplan: "floor-plan",
  payments: "billing",
  files: "documents",
};

export function dashboardHref(route: ClientDashboardRoute, eventId?: string, portalView?: ClientPortalView) {
  if (!eventId && portalView) return CLIENT_PORTAL_VIEW_HREFS[portalView];
  if (!eventId) return PORTAL_HREFS[route] ?? "/dashboard/events";
  return `/dashboard/events/${eventId}/${EVENT_PATH_SEGMENT[route] ?? route}`;
}

export function clientEventCardOpenRoute(event: { archived: boolean }): ClientDashboardRoute {
  return event.archived ? "summary" : "overview";
}

export function clientEventWorkspaceAvailable(event: { archived: boolean } | undefined): boolean {
  return Boolean(event && !event.archived);
}

const LOADING_ROUTE_VARIANTS = {
  request: "request",
  events: "events",
  floorplan: "floorplan",
  messages: "messages",
  home: "home",
} as const;

type LoadingRouteVariant = keyof typeof LOADING_ROUTE_VARIANTS;

function isLoadingRouteVariant(route: ClientDashboardRoute): route is LoadingRouteVariant {
  return route in LOADING_ROUTE_VARIANTS;
}

export function dashboardLoadingVariant(route: ClientDashboardRoute) {
  if (isLoadingRouteVariant(route)) return LOADING_ROUTE_VARIANTS[route];
  return "event";
}

export function findClientSidebarLink(id: string): ClientSidebarLink | undefined {
  for (const item of CLIENT_SIDEBAR_ITEMS) {
    if (item.id === id) return item;
    const subItem = item.subItems?.find((candidate) => candidate.id === id);
    if (subItem) return subItem;
  }
  return undefined;
}

export function portalViewFromLink(item: ClientSidebarLink): ClientPortalView | undefined {
  return "icon" in item || item.eventScoped ? undefined : (item.id as ClientPortalView);
}

export function activeNavItemId(route: ClientDashboardRoute, eventScoped: boolean) {
  return (eventScoped ? EVENT_ROUTE_TO_NAV_ITEM[route] : PORTAL_ROUTE_TO_NAV_ITEM[route])
    ?? EVENT_ROUTE_TO_NAV_ITEM[route]
    ?? PORTAL_ROUTE_TO_NAV_ITEM[route]
    ?? "client-dashboard";
}
