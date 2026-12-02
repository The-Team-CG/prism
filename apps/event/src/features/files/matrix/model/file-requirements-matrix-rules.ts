import { formatPortalDate } from "@prism/ui/format-date";
import type {
  CreateFileRequirementInput,
  PrismFileRequirementItem,
  UpdateFileRequirementInput,
} from "@prism/types";
import { FILE_REQUIREMENT_ROLES } from "@prism/types";
import { roleLabel } from "@/features/pmcm-kit/model/display-labels";

export const FILE_REQUESTS_HELP_COPY =
  "Files you ask the client, suppliers or coordinators to send. They upload from their own portal, and you approve or reject each file here or in Library.";

export const FILE_REQUIREMENT_ROLE_OPTIONS = FILE_REQUIREMENT_ROLES.map((value) => ({ value, label: roleLabel(value) }));

/** Form state for PMCM edits. Strings are raw input values; the use-case validates them through @prism/types. */
export type FileRequirementDraft = {
  key: string;
  label: string;
  ownerRole: string;
  visibleToRoles: string[];
  required: boolean;
  dueDate: string;
  /** Days before the event the file is due; when set it replaces the date and moves with the event. */
  dueOffsetDays: string;
  notes: string;
  /** What the sender should send; they see it in their portal. */
  instructions: string;
  targetSupplierIds?: string[];
  targetSpecific?: boolean;
};

export function emptyFileRequirementDraft(): FileRequirementDraft {
  return { key: "", label: "", ownerRole: "client", visibleToRoles: ["pmcm-admin", "client"], required: true, dueDate: "", dueOffsetDays: "", notes: "", instructions: "" };
}

export function draftFromFileRequirementItem(item: PrismFileRequirementItem): FileRequirementDraft {
  return {
    key: item.key,
    label: item.label,
    ownerRole: item.ownerRole,
    visibleToRoles: [...item.visibleToRoles],
    required: item.required,
    dueDate: item.dueDate ? item.dueDate.slice(0, 10) : "",
    dueOffsetDays: item.dueOffsetDays === undefined ? "" : String(item.dueOffsetDays),
    notes: item.notes ?? "",
    instructions: item.instructions ?? "",
    targetSupplierIds: item.targetSupplierIds ?? [],
    targetSpecific: Boolean(item.targetSupplierIds?.length),
  };
}

/** A due date is the end of the chosen PMCM calendar day, so a same-day upload is not overdue. */
export function dueDateToIso(date: string): string | null {
  if (!date) return null;
  return new Date(`${date}T23:59:59`).toISOString();
}

export function formatFileRequirementDate(iso: string) {
  return formatPortalDate(iso);
}

function sameMembers(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && [...left].sort().join(",") === [...right].sort().join(",");
}

/**
 * Only changed fields are sent, with the revision the edit was based on.
 * Returns null when nothing changed so the form can skip the request.
 * Derived items keep their label because the API rejects relabelling them.
 */
function labelChange(item: PrismFileRequirementItem, draft: FileRequirementDraft): Partial<UpdateFileRequirementInput> {
  return item.origin === "custom" && draft.label.trim() !== item.label ? { label: draft.label.trim() } : {};
}

const offsetOf = (value: string) => (value.trim() === "" ? null : Number(value));

/** "Days before the event" wins over a date; clearing it falls back to the date in the form. */
function dueAtChange(item: PrismFileRequirementItem, draft: FileRequirementDraft): Partial<UpdateFileRequirementInput> {
  const offset = offsetOf(draft.dueOffsetDays);
  if (offset !== null) return offset !== item.dueOffsetDays ? { dueOffsetDays: offset } : {};
  if (item.dueOffsetDays !== undefined) return { dueOffsetDays: null, dueAt: dueDateToIso(draft.dueDate) };
  return draft.dueDate !== (item.dueDate ? item.dueDate.slice(0, 10) : "") ? { dueAt: dueDateToIso(draft.dueDate) } : {};
}

/** Who sends it, who sees it, whether it is required, and which suppliers it is for. */
function audienceChanges(item: PrismFileRequirementItem, draft: FileRequirementDraft): Partial<UpdateFileRequirementInput> {
  const changes: Partial<UpdateFileRequirementInput> = {};
  if (draft.ownerRole !== item.ownerRole) changes.ownerRole = draft.ownerRole as UpdateFileRequirementInput["ownerRole"];
  if (!sameMembers(draft.visibleToRoles, item.visibleToRoles)) changes.visibleToRoles = draft.visibleToRoles as UpdateFileRequirementInput["visibleToRoles"];
  if (draft.required !== item.required) changes.required = draft.required;
  const targets = draft.ownerRole === "supplier" && draft.targetSpecific ? draft.targetSupplierIds ?? [] : [];
  if (!sameMembers(targets, item.targetSupplierIds ?? [])) changes.targetSupplierIds = targets;
  return changes;
}

/** PMCM's note and what to send; an emptied field clears it. */
function textChanges(item: PrismFileRequirementItem, draft: FileRequirementDraft): Partial<UpdateFileRequirementInput> {
  const changes: Partial<UpdateFileRequirementInput> = {};
  if (draft.notes.trim() !== (item.notes ?? "")) changes.notes = draft.notes.trim() || null;
  if (draft.instructions.trim() !== (item.instructions ?? "")) changes.instructions = draft.instructions.trim() || null;
  return changes;
}

export function buildFileRequirementUpdate(item: PrismFileRequirementItem, draft: FileRequirementDraft): UpdateFileRequirementInput | null {
  const changes: Partial<UpdateFileRequirementInput> = { ...labelChange(item, draft), ...dueAtChange(item, draft), ...audienceChanges(item, draft), ...textChanges(item, draft) };
  if (Object.keys(changes).length === 0) return null;
  return { ...changes, expectedRevision: item.revision ?? 0 };
}

/** A file's key from its name: "Venue permit (signed)" → "venue_permit_signed". The API wants a lowercase slug. */
export function fileRequirementKey(label: string): string {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const key = /^[a-z]/.test(slug) ? slug : `file_${slug}`;
  return key.length >= 2 ? key.slice(0, 63).replace(/_+$/, "") : "file_request";
}

export function buildFileRequirementCreate(draft: FileRequirementDraft): CreateFileRequirementInput {
  return {
    key: draft.key.trim() || fileRequirementKey(draft.label),
    label: draft.label.trim(),
    ownerRole: draft.ownerRole as CreateFileRequirementInput["ownerRole"],
    visibleToRoles: draft.visibleToRoles as CreateFileRequirementInput["visibleToRoles"],
    required: draft.required,
    ...(offsetOf(draft.dueOffsetDays) !== null ? { dueOffsetDays: offsetOf(draft.dueOffsetDays)! } : { dueAt: dueDateToIso(draft.dueDate) }),
    sourceWorkflow: "custom",
    notes: draft.notes.trim() || undefined,
    instructions: draft.instructions.trim() || undefined,
    targetSupplierIds: draft.ownerRole === "supplier" && draft.targetSpecific ? draft.targetSupplierIds ?? [] : [],
  };
}

const STATUS_ORDER: Record<string, number> = {
  missing: 0,
  pending: 1,
  submitted: 2,
  generated: 3,
  approved: 4,
  complete: 5,
};

export function sortFileRequirementItems(items: PrismFileRequirementItem[]) {
  return [...items].sort((left, right) => {
    const overdue = Number(right.overdue) - Number(left.overdue);
    return overdue || (STATUS_ORDER[left.status] ?? 9) - (STATUS_ORDER[right.status] ?? 9) || left.label.localeCompare(right.label);
  });
}

/**
 * The files PMCM asked for. The built-in rows (conforme, floorplan, billing, close-out) are not files anyone sends:
 * they follow their own workflow, and the close-out ones are Closure's close gates.
 */
export function requestedFiles(items: PrismFileRequirementItem[]) {
  return items.filter((item) => item.origin === "custom");
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

const OWNER_NOUN: Record<string, string> = { client: "the client", supplier: "suppliers", coordinator: "coordinators", "pmcm-admin": "PMCM" };

/** "2 waiting on the client, 1 on suppliers · 1 to review · 1 overdue": who PMCM is waiting on, and what waits on PMCM. */
export function fileRequestSummary(items: PrismFileRequirementItem[]): string | null {
  if (items.length === 0) return null;
  const waiting = new Map<string, number>();
  for (const item of items) {
    if (item.status === "missing") waiting.set(item.ownerRole, (waiting.get(item.ownerRole) ?? 0) + 1);
  }
  const owners = [...waiting.entries()].map(([role, count], index) => `${count} ${index === 0 ? "waiting " : ""}on ${OWNER_NOUN[role] ?? roleLabel(role)}`);
  const review = items.filter((item) => item.status === "submitted").length;
  const overdue = items.filter((item) => item.overdue).length;
  const parts = [owners.join(", "), review ? `${review} to review` : "", overdue ? `${overdue} overdue` : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : `All ${plural(items.length, "file")} approved`;
}

function names(list: string[]) {
  return list.length <= 2 ? list.join(" and ") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
}

/** Who sends the file: "The client sends this", "Atlas Sound and Bravo Lights send this", "Each booked supplier sends this". */
export function fileRequestOwner(item: Pick<PrismFileRequirementItem, "ownerRole" | "targetSupplierIds" | "supplierFulfilments">): string {
  if (item.ownerRole === "supplier") {
    const targeted = item.targetSupplierIds?.length ? (item.supplierFulfilments ?? []).map((fulfilment) => fulfilment.supplierName) : [];
    if (targeted.length) return `${names(targeted)} ${targeted.length === 1 ? "sends" : "send"} this`;
    return "Each booked supplier sends this";
  }
  if (item.ownerRole === "client") return "The client sends this";
  if (item.ownerRole === "coordinator") return "The coordinator sends this";
  if (item.ownerRole === "pmcm-admin") return "PMCM adds this";
  return `${roleLabel(item.ownerRole)} sends this`;
}

/** Who else sees the file, said only when it reaches beyond PMCM and the sender: "Also shown to Coordinator". */
export function fileRequestAudience(item: Pick<PrismFileRequirementItem, "ownerRole" | "visibleToRoles">): string | null {
  const extra = [...new Set(item.visibleToRoles)].filter((role) => role !== "pmcm-admin" && role !== item.ownerRole);
  return extra.length ? `Also shown to ${extra.map(roleLabel).join(", ")}` : null;
}

/** Where one requested file stands, from PMCM's side. */
export function fileRequestStatus(item: Pick<PrismFileRequirementItem, "status" | "reviewReason" | "supplierFulfilments">): { label: string; tone: "attention" | "primary" | "success" } {
  if (item.status === "approved" || item.status === "complete") return { label: "Approved", tone: "success" };
  if (item.status === "submitted") return { label: item.supplierFulfilments ? "Sent" : "To review", tone: "primary" };
  if (item.reviewReason) return { label: "Rejected, waiting for a new file", tone: "attention" };
  return { label: "Not sent yet", tone: "attention" };
}

/** How many of the booked suppliers have sent their copy. */
export function supplierProgress(item: Pick<PrismFileRequirementItem, "supplierFulfilments">): string | null {
  const fulfilments = item.supplierFulfilments;
  if (!fulfilments) return null;
  if (fulfilments.length === 0) return "No supplier is booked on this event yet";
  const sent = fulfilments.filter((fulfilment) => fulfilment.status !== "missing").length;
  return `${sent} of ${plural(fulfilments.length, "supplier")} sent theirs`;
}

/** "due Dec 3, 2026 · 7 days before the event": the due date, and the rule behind it when it follows the event. */
export function fileRequestDue(item: Pick<PrismFileRequirementItem, "dueDate" | "dueOffsetDays">): string | null {
  if (!item.dueDate) return null;
  const rule = item.dueOffsetDays === undefined ? "" : item.dueOffsetDays === 0 ? " · on the event day" : ` · ${plural(item.dueOffsetDays, "day")} before the event`;
  return `due ${formatFileRequirementDate(item.dueDate)}${rule}`;
}

/** Files PMCM can open from a request: the sender's latest upload, or each supplier's. */
export function fileRequestUploads(item: Pick<PrismFileRequirementItem, "status" | "uploadedObjectId" | "supplierFulfilments">): Array<{ objectId: string; label: string; toReview: boolean }> {
  if (item.supplierFulfilments) {
    return item.supplierFulfilments.flatMap((fulfilment) => (fulfilment.uploadedObjectId && fulfilment.status !== "missing"
      ? [{ objectId: fulfilment.uploadedObjectId, label: fulfilment.supplierName, toReview: fulfilment.status === "submitted" }]
      : []));
  }
  return item.uploadedObjectId && item.status !== "missing" ? [{ objectId: item.uploadedObjectId, label: "", toReview: item.status === "submitted" }] : [];
}

/** Someone still owes the file, so a reminder would reach them. */
export function fileRequestAwaited(item: Pick<PrismFileRequirementItem, "status" | "supplierFulfilments">): boolean {
  if (item.supplierFulfilments) return item.supplierFulfilments.some((fulfilment) => fulfilment.status === "missing");
  return item.status === "missing";
}
