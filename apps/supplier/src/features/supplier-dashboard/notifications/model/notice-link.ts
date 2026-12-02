import type { NotificationAction } from "@prism/types";
import type { NoticeLink } from "@prism/ui/notifications";
import { conversationHash } from "@prism/ui/portal-path";
import { supplierSectionHref, supplierWorkTargetHref } from "../../workspace/model/supplier-workspace-types";

export type { NoticeLink };

export function supplierNoticeLink(action: NotificationAction | undefined): NoticeLink | null {
  if (action?.kind === "supplier_schedule") {
    return { href: supplierWorkTargetHref("bookings", action.requestId), label: `Review schedule revision ${action.revision}` };
  }
  if (action?.kind === "conversation") return { href: `${supplierSectionHref("messages")}${conversationHash(action.threadId)}`, label: "Open conversation" };
  if (action?.kind === "privacy_request") return { href: supplierSectionHref("privacy"), label: "Open privacy" };
  if (action?.kind === "event_section" && action.section === "files") return { href: supplierSectionHref("files"), label: "Open files" };
  if (action?.kind === "event_section" && action.section === "billing") return { href: supplierSectionHref("payments"), label: "Open payments" };
  return null;
}
