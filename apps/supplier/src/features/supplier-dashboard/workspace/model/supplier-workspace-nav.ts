import { unreadNavBadge } from "@prism/ui/chat";
import { unreadNoticeBadge } from "@prism/ui/notifications";
import { countNavBadge } from "@prism/ui/nav-badge";
import type { PrismMobileBar } from "@prism/ui";
import { PRISM_NAV_ICONS } from "@prism/ui/nav-icons";
import {
  BadgeCheck,
  Bell,
  ClipboardList,
  CalendarDays,
  FileText,
  HelpCircle,
  PackageCheck,
  User,
  UserRound,
  ShieldCheck,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { supplierSectionHref, type SupplierDashboardSection } from "../model/supplier-workspace-types";

const WORK = "Workspace";
const RECORDS = "Money and records";

export function supplierNavItems(input: {
  needsActionCount: number;
  quoteNeedingSubmission: number;
  handoffPending: number;
  messagesUnread?: number;
  noticesUnread?: number;
  newPayouts?: number;
}) {
  const items = [
    { id: "dashboard", label: "Today", icon: Warehouse, badge: input.needsActionCount || undefined, section: WORK },
    { id: "requests", label: "Requests & quotes", shortLabel: "Requests", icon: PRISM_NAV_ICONS.Requests, badge: input.quoteNeedingSubmission || undefined, section: WORK },
    { id: "bookings", label: "Bookings", icon: BadgeCheck, badge: input.handoffPending || undefined, section: WORK },
    { id: "calendar", label: "Calendar", icon: CalendarDays, section: WORK },
    { id: "messages", label: "Messages", icon: PRISM_NAV_ICONS.Messages, ...unreadNavBadge(input.messagesUnread), section: WORK },
    { id: "notifications", label: "Notifications", icon: Bell, ...unreadNoticeBadge(input.noticesUnread), section: WORK },
    { id: "payments", label: "Payments", icon: Wallet, ...countNavBadge(input.newPayouts, "new payment"), section: RECORDS },
    { id: "files", label: "Files", icon: PRISM_NAV_ICONS.Files, section: RECORDS },
    { id: "profile", label: "Services & profile", icon: User, section: RECORDS },
  ] as Array<{ id: SupplierDashboardSection; label: string; shortLabel?: string; icon: LucideIcon; badge?: string | number; badgeLabel?: string; section: string }>;
  return items.map((item) => ({ ...item, href: supplierSectionHref(item.id) }));
}

export function supplierAccountMenuItems(onNavigate: (section: SupplierDashboardSection) => void) {
  return [
    { id: "account", label: "Account", icon: UserRound, onSelect: () => onNavigate("account") },
    { id: "privacy", label: "Privacy", icon: ShieldCheck, onSelect: () => onNavigate("privacy") },
    { id: "support", label: "Help & support", icon: HelpCircle, onSelect: () => onNavigate("support") },
  ];
}

export function supplierCommandActions(input: {
  quoteNeedingSubmission: number;
  openRequestCount: number;
  handoffPending: number;
  readinessInfoCount: number | null;
  onNavigate: (section: SupplierDashboardSection) => void;
}) {
  const requestLabel = input.quoteNeedingSubmission
    ? `${input.quoteNeedingSubmission} quote(s) need submission`
    : `${input.openRequestCount} open request(s)`;
  const bookingLabel = input.handoffPending
    ? "Booking handoff needs action"
    : input.readinessInfoCount != null
      ? `${input.readinessInfoCount} readiness item(s) monitored`
      : "Handoff is clear";
  const bookingPending = Boolean(input.handoffPending);

  return [
    {
      id: "requests",
      label: requestLabel,
      description: "Submit or revise before the deadline.",
      icon: ClipboardList,
      status: input.quoteNeedingSubmission ? "pending" : "completed",
      onSelect: () => input.onNavigate("requests"),
    },
    {
      id: "bookings",
      label: bookingLabel,
      description: "Confirm assignment, readiness, and contract.",
      icon: PackageCheck,
      status: bookingPending ? "pending" : "confirmed",
      onSelect: () => input.onNavigate("bookings"),
    },
  ];
}

export const SUPPLIER_MOBILE_BAR: PrismMobileBar = {
  tabs: ["dashboard", "requests", "bookings", "payments"],
  header: ["messages", "notifications"],
};
