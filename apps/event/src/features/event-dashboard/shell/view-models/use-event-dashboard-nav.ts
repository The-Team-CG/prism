import { unreadNavBadge } from "@prism/ui/chat";
import { unreadNoticeBadge } from "@prism/ui/notifications";
import {
  Archive,
  Bell,
  Landmark,
  Database,
  CircleUserRound,
  Contact,
  FileSignature,
  Gamepad2,
  FileText,
  Inbox,
  LayoutGrid,
  MapPinned,
  MessageSquareText,
  Radio,
  Settings,
  ShieldCheck,
  Truck,
  UsersRound,
} from "lucide-react";
import type { PrismMobileBar, PrismNavItem } from "@prism/ui";
import { PRISM_NAV_ICONS } from "@prism/ui/nav-icons";
import { isBeforePrismEventDay, type PrismLifecycleStage } from "@prism/types";
import { optionalNavBadge } from "../model/event-dashboard-nav-copy";

/**
 * Static PMCM dashboard nav configuration, extracted from
 * use-event-dashboard-shell-view-model.ts (see
 * docs/reviews/2026-09-01-fe-be-architecture-alignment.md, finding F3).
 * These are plain functions over their params — no React/Next dependency,
 * no hooks — kept separate from the VM's routing/data-loading concerns.
 */
export function loadingShellNavItems(inEventWorkspace: boolean): PrismNavItem[] {
  return eventPortalNavItems({ inEventWorkspace });
}

/**
 * PMCM's phone bar. On the desk: the inbox, events, inquiries and the calendar, with notifications in the top bar and
 * the network, finance and administration under More. Inside an event: what PMCM checks on the move, with the event's
 * messages in the top bar and the rest of the workspace, plus the way back, under More.
 */
export function pmcmMobileBar(inEventWorkspace: boolean): PrismMobileBar {
  return inEventWorkspace
    ? { tabs: ["event-overview", "event-planning", "event-suppliers", "event-timeline"], header: ["event-messages"] }
    : { tabs: ["dashboard", "events-list", "inquiries", "calendar"], header: ["notifications"] };
}

const THIS_STAGE = "This stage";
const ALWAYS = "Always";
const LATER = "Opens later";
const DONE = "Done";

type EventTabId = "event-overview" | "event-planning" | "event-floorplans" | "event-suppliers" | "event-staff" | "event-budget" | "event-files" | "event-messages" | "event-compliance" | "event-games" | "event-timeline" | "event-report";

/** "Dec 11" for a calendar date key or ISO instant, in Philippine time. */
function shortDate(value: string): string {
  const date = new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Manila" });
}

/**
 * Which tabs each lifecycle stage works in, which stay open throughout, which open later (with when) and which are
 * finished. Later tabs stay reachable, drawn quietly, so nothing disappears; the order follows the work.
 */
function stageLayout(stage: PrismLifecycleStage, eventDay: string): Array<[EventTabId, string, { hint?: string; complete?: boolean }?]> {
  switch (stage) {
    case "inquiry":
    case "briefing_proposal":
      return [
        ["event-overview", THIS_STAGE], ["event-planning", THIS_STAGE], ["event-suppliers", THIS_STAGE],
        ["event-messages", ALWAYS], ["event-files", ALWAYS], ["event-compliance", ALWAYS],
        ["event-floorplans", LATER, { hint: "visit" }], ["event-budget", LATER, { hint: "signing" }], ["event-staff", LATER, { hint: "planning" }],
        ["event-games", LATER, { hint: "planning" }], ["event-timeline", LATER, { hint: eventDay }], ["event-report", LATER, { hint: "after" }],
      ];
    case "conforme":
      return [
        ["event-overview", THIS_STAGE], ["event-budget", THIS_STAGE],
        ["event-messages", ALWAYS], ["event-files", ALWAYS], ["event-planning", ALWAYS], ["event-suppliers", ALWAYS], ["event-compliance", ALWAYS],
        ["event-floorplans", LATER, { hint: "signing" }], ["event-staff", LATER, { hint: "signing" }], ["event-games", LATER, { hint: "signing" }],
        ["event-timeline", LATER, { hint: eventDay }], ["event-report", LATER, { hint: "after" }],
      ];
    case "planning":
      return [
        ["event-overview", THIS_STAGE], ["event-planning", THIS_STAGE], ["event-suppliers", THIS_STAGE], ["event-staff", THIS_STAGE],
        ["event-floorplans", THIS_STAGE], ["event-budget", THIS_STAGE], ["event-games", THIS_STAGE], ["event-timeline", THIS_STAGE, { hint: eventDay }],
        ["event-messages", ALWAYS], ["event-files", ALWAYS], ["event-compliance", ALWAYS],
        ["event-report", LATER, { hint: "after" }],
      ];
    case "event_day":
      return [
        ["event-overview", THIS_STAGE], ["event-timeline", THIS_STAGE], ["event-games", THIS_STAGE], ["event-suppliers", THIS_STAGE], ["event-staff", THIS_STAGE],
        ["event-messages", ALWAYS], ["event-budget", ALWAYS], ["event-files", ALWAYS], ["event-floorplans", ALWAYS], ["event-planning", ALWAYS], ["event-compliance", ALWAYS],
        ["event-report", LATER, { hint: "after" }],
      ];
    case "closure_archive":
      return [
        ["event-overview", THIS_STAGE], ["event-report", THIS_STAGE], ["event-compliance", THIS_STAGE], ["event-budget", THIS_STAGE], ["event-files", THIS_STAGE],
        ["event-messages", ALWAYS], ["event-suppliers", ALWAYS], ["event-staff", ALWAYS],
        ["event-timeline", DONE, { complete: true }], ["event-games", DONE, { complete: true }], ["event-planning", DONE, { complete: true }], ["event-floorplans", DONE, { complete: true }],
      ];
  }
}

/**
 * The open event's tabs, grouped by its lifecycle stage: what this stage works in first, what stays open throughout,
 * then what opens later with when, or what is finished. Before the stage is known it lays out pre-planning.
 */
function eventWorkspaceNavItems(
  stage: PrismLifecycleStage | undefined,
  eventDate: string | undefined,
  counts: {
    assignmentCount?: number;
    quoteCount?: number;
    draftCount?: number;
    paymentCount?: number;
    closeoutCount?: number;
    /** Unread messages in the open event's conversations; shown on that event's Messages item. */
    unreadMessages?: number;
  },
): PrismNavItem[] {
  const preEvent = !stage || isBeforePrismEventDay(stage);
  const tabs: Record<EventTabId, PrismNavItem> = {
    "event-overview": { id: "event-overview", icon: LayoutGrid, label: "Overview" },
    "event-planning": { id: "event-planning", icon: PRISM_NAV_ICONS.Planning, label: "Planning & decisions", shortLabel: "Planning" },
    "event-floorplans": { id: "event-floorplans", icon: MapPinned, label: "Floorplans", badge: optionalNavBadge(counts.draftCount) },
    "event-suppliers": { id: "event-suppliers", icon: Truck, label: "Suppliers", badge: optionalNavBadge(counts.quoteCount) },
    "event-staff": { id: "event-staff", icon: UsersRound, label: "Team & roles", badge: optionalNavBadge(counts.assignmentCount) },
    "event-budget": { id: "event-budget", icon: PRISM_NAV_ICONS.Billing, label: "Billing", badge: optionalNavBadge(counts.paymentCount) },
    "event-files": { id: "event-files", icon: FileText, label: "Files" },
    "event-messages": { id: "event-messages", icon: MessageSquareText, label: "Messages", ...unreadNavBadge(counts.unreadMessages) },
    // UAT 7.9: rules and compliance have their own page, open at every stage instead of waiting for Post-event.
    "event-compliance": { id: "event-compliance", icon: ShieldCheck, label: "Rules & compliance", shortLabel: "Compliance" },
    "event-games": { id: "event-games", icon: Gamepad2, label: "Registration & games" },
    "event-timeline": { id: "event-timeline", icon: Radio, label: "Live operations", shortLabel: "Live" },
    "event-report": { id: "event-report", icon: Archive, label: "Post-event", badge: preEvent ? undefined : optionalNavBadge(counts.closeoutCount) },
  };
  return stageLayout(stage ?? "planning", eventDate ? shortDate(eventDate) : "event day").map(([id, section, marks]) => {
    const item = { ...tabs[id], section };
    if (section === LATER) return { ...item, quiet: true, badge: undefined, hint: marks?.hint };
    if (marks?.complete) return { ...item, badge: undefined, complete: true };
    return marks?.hint && !item.badge ? { ...item, hint: marks.hint } : item;
  });
}

/**
 * PMCM navigation has two modes. On the all-events desk it lists PMCM's global work. Inside one event's
 * route it becomes that event's workspace, with All events and Inbox as the explicit way back.
 */
export function eventPortalNavItems({
  inEventWorkspace,
  eventStage,
  eventDate,
  disabledModules = [],
  inquiryCount,
  commandInboxCount,
  financeCount,
  assignmentCount,
  quoteCount,
  draftCount,
  paymentCount,
  closeoutCount,
  unreadMessages,
  unreadNotices,
}: {
  inEventWorkspace: boolean;
  eventStage?: PrismLifecycleStage;
  /** The open event's date, for when its event-day tabs open. */
  eventDate?: string;
  /** FR-24: modules PMCM switched off for the selected event. */
  disabledModules?: readonly string[];
  inquiryCount?: number;
  commandInboxCount?: number | string;
  /** Money work waiting on PMCM across events: overdue, to verify or apply, disputes, late payouts. */
  financeCount?: number;
  assignmentCount?: number;
  quoteCount?: number;
  draftCount?: number;
  paymentCount?: number;
  closeoutCount?: number;
  /** Unread messages in the open event's conversations. */
  unreadMessages?: number;
  /** Notifications the account has not opened, across every event. */
  unreadNotices?: number;
}): PrismNavItem[] {
  const inbox: PrismNavItem = { id: "dashboard", icon: Inbox, label: "Inbox", section: "PMCM", badge: optionalNavBadge(commandInboxCount) };
  if (inEventWorkspace) {
    return [
      ...eventWorkspaceNavItems(eventStage, eventDate, { assignmentCount, quoteCount, draftCount, paymentCount, closeoutCount, unreadMessages })
        .filter((item) => item.id !== "event-floorplans" || !disabledModules.includes("floorplans")),
      { id: "events-list", icon: PRISM_NAV_ICONS["All events"], label: "All events", section: "Back to" },
      { ...inbox, section: "Back to" },
    ];
  }
  return [
    inbox,
    { id: "inquiries", icon: FileSignature, label: "Inquiries", section: "PMCM", badge: optionalNavBadge(inquiryCount) },
    { id: "clients", icon: CircleUserRound, label: "Clients", section: "PMCM" },
    { id: "events-list", icon: PRISM_NAV_ICONS.Events, label: "Events", section: "PMCM" },
    { id: "calendar", icon: PRISM_NAV_ICONS.Calendar, label: "Calendar", section: "PMCM" },
    { id: "notifications", icon: Bell, label: "Notifications", section: "PMCM", ...unreadNoticeBadge(unreadNotices) },
    { id: "suppliers", icon: PRISM_NAV_ICONS.Suppliers, label: "Suppliers", section: "Network" },
    { id: "team", icon: Contact, label: "Team", section: "Network" },
    { id: "finance", icon: Landmark, label: "Finance", section: "Finance", badge: optionalNavBadge(financeCount) },
    { id: "audit", icon: ShieldCheck, label: "Audit", section: "Administration" },
    { id: "privacy", icon: Database, label: "Privacy", section: "Administration" },
    { id: "settings", icon: Settings, label: "Settings", section: "Administration" },
  ];
}
