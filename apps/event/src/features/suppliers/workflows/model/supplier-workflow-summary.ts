import type { PrismPmcmSupplierWorkflowWorkspace } from "@prism/types";
import { formatPortalDateTime } from "@prism/ui/format-date";

export type SummaryTone = "attention" | "done" | "idle";
export type SummaryCell = { text: string; tone: SummaryTone };

export type SupplierWorkflowSummary = {
  schedule: SummaryCell;
  contract: SummaryCell;
  deliverables: SummaryCell;
  payables: SummaryCell;
  /** Something in the row waits on PMCM: the row is tinted and sorts first. */
  needsPmcm: boolean;
};

const peso = (value: number) => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(value);

function scheduleCell(row: PrismPmcmSupplierWorkflowWorkspace): SummaryCell {
  if (!row.schedule) return { text: "Not set", tone: "attention" };
  if (row.schedule.changeRequestNote) return { text: "Change requested", tone: "attention" };
  return { text: formatPortalDateTime(row.schedule.ingressAt), tone: "done" };
}

function contractCell(row: PrismPmcmSupplierWorkflowWorkspace): SummaryCell {
  const latest = [...row.contracts].sort((a, b) => b.version - a.version)[0];
  if (!latest) return { text: "None yet", tone: "idle" };
  if (latest.quoteMismatch) return { text: `v${latest.version} differs from quote`, tone: "attention" };
  if (latest.reviewStatus === "submitted") return { text: `v${latest.version} to review`, tone: "attention" };
  if (latest.reviewStatus === "changes_requested") return { text: `v${latest.version} sent back`, tone: "idle" };
  return { text: `v${latest.version} accepted`, tone: "done" };
}

function deliverablesCell(row: PrismPmcmSupplierWorkflowWorkspace): SummaryCell {
  const live = row.creativeTasks.filter((task) => task.status !== "cancelled");
  if (live.length === 0) return { text: "None", tone: "idle" };
  const toReview = live.filter((task) => task.status === "submitted").length;
  if (toReview) return { text: `${toReview} to review`, tone: "attention" };
  const accepted = live.filter((task) => task.status === "accepted").length;
  return { text: `${accepted} of ${live.length} accepted`, tone: accepted === live.length ? "done" : "idle" };
}

function payablesCell(row: PrismPmcmSupplierWorkflowWorkspace): SummaryCell {
  const live = row.payables.filter((milestone) => milestone.status !== "cancelled");
  if (live.length === 0) return { text: "No milestones", tone: "idle" };
  const total = live.reduce((sum, milestone) => sum + milestone.amount, 0);
  const released = live.reduce((sum, milestone) => sum + milestone.amountReleased, 0);
  return { text: `${peso(released)} of ${peso(total)}`, tone: released >= total ? "done" : "idle" };
}

/** One booked supplier's delivery, contract, deliverables and money as four short cells, for its row. */
export function summarizeSupplierWorkflow(row: PrismPmcmSupplierWorkflowWorkspace): SupplierWorkflowSummary {
  const cells = { schedule: scheduleCell(row), contract: contractCell(row), deliverables: deliverablesCell(row), payables: payablesCell(row) };
  return { ...cells, needsPmcm: Object.values(cells).some((cell) => cell.tone === "attention") };
}

type ScheduleWindowDraft = { ingressAt: string; egressAt: string };
type OtherBooking = { supplierName: string; schedule: { ingressAt: string; egressAt: string } | null };

/** A `<input type="datetime-local">` value (local time, minutes) for a stored ISO time. */
export function toDateTimeInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * UAT 8.7: what the ingress form shows while PMCM sets a window. Any exact time saves, midnight and 2 AM included; the
 * window must end after it starts; and a window that overlaps another booked supplier's is flagged, not refused.
 */
export function checkScheduleDraft(draft: ScheduleWindowDraft, others: OtherBooking[]) {
  const start = draft.ingressAt ? Date.parse(draft.ingressAt) : Number.NaN;
  const end = draft.egressAt ? Date.parse(draft.egressAt) : Number.NaN;
  if (Number.isNaN(start) || Number.isNaN(end)) return { ready: false, window: null, problem: null, overlaps: [] as string[] };
  if (end <= start) return { ready: false, window: null, problem: "Egress must be after ingress.", overlaps: [] as string[] };
  const overlaps = others
    .filter((other) => other.schedule && Date.parse(other.schedule.ingressAt) < end && start < Date.parse(other.schedule.egressAt))
    .map((other) => `${other.supplierName} (${formatPortalDateTime(other.schedule!.ingressAt)} – ${formatPortalDateTime(other.schedule!.egressAt)})`);
  return { ready: true, window: `${durationLabel(Math.round((end - start) / 60_000))} on site`, problem: null, overlaps };
}
