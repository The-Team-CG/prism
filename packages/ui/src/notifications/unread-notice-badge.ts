import { countNavBadge } from "../nav-badge";

export function unreadNoticeBadge(unread: number | undefined): { badge: string | number; badgeLabel: string } | undefined {
  return countNavBadge(unread, "unread notification", "unread notifications");
}
