import { countNavBadge } from "../nav-badge";

export function unreadNavBadge(unread: number | undefined): { badge: string | number; badgeLabel: string } | undefined {
  return countNavBadge(unread, "unread message", "unread messages");
}
