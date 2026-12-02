import type { NotificationAction } from "@prism/types";
import type { NoticeLink } from "@prism/ui/notifications";
import { conversationHash } from "@prism/ui/portal-path";
import { COORDINATOR_HOME_PATH, coordinatorViewSearch } from "@/features/coordinators/desk/model/coordinator-portal-routes";
import { eventWorkspaceHref } from "@/features/event-dashboard/shell/model/event-dashboard-routing";

export type { NoticeLink };

type EventSection = Extract<NotificationAction, { kind: "event_section" }>["section"];
type WorkspaceTab = Parameters<typeof eventWorkspaceHref>[1];

const SECTION_LINKS: Record<EventSection, { tab: WorkspaceTab; label: string }> = {
  overview: { tab: "overview", label: "Open event" },
  briefing: { tab: "briefing", label: "Open planning" },
  proposal: { tab: "briefing", label: "Open proposal" },
  changes: { tab: "briefing", label: "Open scope changes" },
  floorplans: { tab: "floorplans", label: "Open floorplans" },
  billing: { tab: "billing", label: "Open billing" },
  files: { tab: "files", label: "Open files" },
  live_ops: { tab: "live-ops", label: "Open live operations" },
};

const COORDINATOR_SECTION_VIEWS: Partial<Record<EventSection, { view: "shift" | "run-sheet"; label: string }>> = {
  overview: { view: "shift", label: "Open my shift" },
  briefing: { view: "shift", label: "Open my shift" },
  live_ops: { view: "run-sheet", label: "Open run sheet" },
};

function coordinatorNoticeLink(action: NotificationAction | undefined): NoticeLink | null {
  if (action?.kind === "conversation") return { href: `${COORDINATOR_HOME_PATH}?view=messages&conversation=${encodeURIComponent(action.threadId)}`, label: "Open conversation" };
  if (action?.kind !== "event_section") return null;
  const target = COORDINATOR_SECTION_VIEWS[action.section];
  return target ? { href: `${COORDINATOR_HOME_PATH}${coordinatorViewSearch(target.view, action.eventId)}`, label: target.label } : null;
}

export function pmcmNoticeLink(action: NotificationAction | undefined, eventId: string | null, role?: string): NoticeLink | null {
  if (role === 'coordinator') return coordinatorNoticeLink(action);
  if (action?.kind === "event_section") {
    const target = SECTION_LINKS[action.section] as (typeof SECTION_LINKS)[EventSection] | undefined;
    return target ? { href: eventWorkspaceHref(action.eventId, target.tab), label: target.label } : null;
  }
  if (action?.kind === "conversation") return { href: `${eventWorkspaceHref(action.eventId, "messages")}${conversationHash(action.threadId)}`, label: "Open conversation" };
  if (action?.kind === "payment_receipt") return { href: `/dashboard/finance/receipts?receipt=${encodeURIComponent(action.receiptId)}`, label: "Check payment" };
  if (action?.kind === "supplier_schedule" && eventId) return { href: eventWorkspaceHref(eventId, "suppliers"), label: "Open suppliers" };
  return null;
}
