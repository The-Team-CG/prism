import { formatPortalTime } from "@prism/ui/format-date";

export function optionalNavBadge(count?: number) {
  return count || undefined;
}

export function coordinatorAttendanceSummary(attendanceStatus: string, statusLabel: string) {
  if (attendanceStatus === "pending") return "Attendance: Not yet marked";
  return `Attendance: ${statusLabel}`;
}

export function coordinatorAttendanceRecordLine(choiceLabel: string, markedAt: string | null) {
  const time = markedAt ? formatPortalTime(markedAt, "") : "";
  return time ? `Marked ${choiceLabel} at ${time}` : `Marked ${choiceLabel}`;
}

export function coordinatorTaskLoggingBlockedCopy(role: string): string {
  const named = role.trim() ? `, "${role.trim()}",` : "";
  return `Your role on this event${named} isn't in the coordinator role catalog, so you can't log tasks yet. Ask PMCM to update your assignment.`;
}

export function coordinatorTaskFormCopy(busy: boolean, routesAway: boolean) {
  return {
    submitLabel: busy ? "Logging task..." : "Log task",
    routesAwayNotice: routesAway
      ? "This task routes to another role queue and will not appear in your list below."
      : null,
  };
}

export function coordinatorIssueFormCopy(busy: boolean) {
  return {
    submitLabel: busy ? "Reporting issue..." : "Report issue",
  };
}


export function coordinatorAttendanceControlCopy({
  hasAssignment,
  replaced,
  windowOpen,
  recordedLabel,
  pendingChoiceLabel,
}: {
  hasAssignment: boolean;
  replaced: boolean;
  windowOpen: boolean;
  recordedLabel: string | null;
  pendingChoiceLabel: string | null;
}) {
  return {
    heading: "Mark your attendance",
    blockedReason: replaced
      ? "This assignment was replaced. Attendance is now recorded against your replacement."
      : hasAssignment
        ? null
        : "No active assignment to mark attendance against.",
    closedReason: windowOpen
      ? null
      : recordedLabel
        ? `Marked ${recordedLabel}.`
        : "Attendance wasn't recorded. Contact PMCM to correct it.",
    confirmPrompt: pendingChoiceLabel
      ? `Mark yourself ${pendingChoiceLabel}? This records a permanent reliability note that cannot be undone.`
      : null,
    confirmLabel: "Yes, mark me Absent",
    cancelLabel: "Cancel",
  };
}
