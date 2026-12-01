import { INQUIRY_EVENT_TYPES, type FileRequirementRole, type PrismFileRequirementTemplate, type UpsertFileRequirementTemplateInput } from "@prism/types";
import { fileRequirementKey } from "../../matrix/model/file-requirements-matrix-rules";

/** One file on a checklist as PMCM edits it. Numbers stay text until saved. */
export type ChecklistRowDraft = {
  /** Kept from the saved checklist so an event's existing request is recognised; new rows get one from the name. */
  key: string;
  label: string;
  ownerRole: FileRequirementRole;
  /** Days before the event the file is due; empty for no due date. */
  dueOffsetDays: string;
  instructions: string;
  required: boolean;
};

export type ChecklistKind = { eventType: string; label: string; count: number };

export const CHECKLIST_SENDERS: ReadonlyArray<{ value: FileRequirementRole; label: string }> = [
  { value: "client", label: "The client" },
  { value: "supplier", label: "Suppliers" },
  { value: "coordinator", label: "The coordinator" },
  { value: "pmcm-admin", label: "PMCM" },
];

/** Checklists are stored by kind in lower case, which is how an event finds its own. */
export function checklistEventType(label: string) {
  return label.trim().toLocaleLowerCase("en-US");
}

/** "corporate event" → "Corporate event", using the inquiry form's wording when it is one of its kinds. */
export function checklistLabel(eventType: string) {
  const known = INQUIRY_EVENT_TYPES.find((kind) => checklistEventType(kind) === checklistEventType(eventType));
  if (known) return known;
  const text = eventType.trim();
  return text.charAt(0).toLocaleUpperCase("en-US") + text.slice(1);
}

/** The kinds of event a checklist can be kept for: the inquiry form's kinds, then any other kind a checklist exists for. */
export function checklistKinds(templates: PrismFileRequirementTemplate[]): ChecklistKind[] {
  const count = new Map(templates.map((template) => [checklistEventType(template.eventType), template.requirements.length]));
  const known = INQUIRY_EVENT_TYPES.filter((kind) => kind !== "Other").map((label) => ({ eventType: checklistEventType(label), label, count: count.get(checklistEventType(label)) ?? 0 }));
  const knownTypes = new Set(known.map((kind) => kind.eventType));
  const others = templates
    .filter((template) => !knownTypes.has(checklistEventType(template.eventType)))
    .map((template) => ({ eventType: checklistEventType(template.eventType), label: checklistLabel(template.eventType), count: template.requirements.length }));
  return [...known, ...others];
}

export function emptyChecklistRow(): ChecklistRowDraft {
  return { key: "", label: "", ownerRole: "client", dueOffsetDays: "", instructions: "", required: true };
}

export function checklistRows(template: PrismFileRequirementTemplate | undefined): ChecklistRowDraft[] {
  if (!template?.requirements.length) return [emptyChecklistRow()];
  return template.requirements.map((item) => ({
    key: item.key,
    label: item.label,
    ownerRole: item.ownerRole,
    dueOffsetDays: item.dueOffsetDays === undefined ? "" : String(item.dueOffsetDays),
    instructions: item.instructions ?? "",
    required: item.required,
  }));
}

/** A key no other file on the checklist has: "guest_list", then "guest_list_2". */
function uniqueKey(base: string, taken: Set<string>) {
  let key = base;
  for (let suffix = 2; taken.has(key); suffix += 1) key = `${base.slice(0, 60)}_${suffix}`;
  taken.add(key);
  return key;
}

/** The checklist as saved: unnamed rows are dropped, every file gets a key, and only PMCM and the sender see it. */
export function checklistInput(eventType: string, rows: ChecklistRowDraft[]): UpsertFileRequirementTemplateInput {
  const taken = new Set<string>();
  const named = rows.filter((row) => row.label.trim());
  // Saved keys are claimed first, so a renamed file keeps the key events already know it by.
  named.forEach((row) => { if (row.key) taken.add(row.key); });
  return {
    eventType: checklistEventType(eventType),
    requirements: named.map((row) => {
      const offset = row.dueOffsetDays.trim();
      const instructions = row.instructions.trim();
      return {
        key: row.key || uniqueKey(fileRequirementKey(row.label), taken),
        label: row.label.trim(),
        ownerRole: row.ownerRole,
        visibleToRoles: [...new Set<FileRequirementRole>(["pmcm-admin", row.ownerRole])],
        required: row.required,
        ...(offset ? { dueOffsetDays: Number(offset) } : {}),
        ...(instructions ? { instructions } : {}),
      };
    }),
  };
}

/** "Guest list · the client · 14 days before the event", for a checklist preview. */
export function checklistItemSummary(item: PrismFileRequirementTemplate["requirements"][number]) {
  const sender = CHECKLIST_SENDERS.find((option) => option.value === item.ownerRole)?.label.toLocaleLowerCase("en-US") ?? item.ownerRole;
  const due = item.dueOffsetDays === undefined ? null : item.dueOffsetDays === 0 ? "due on the event day" : `${item.dueOffsetDays} days before the event`;
  return [item.label, sender, due].filter(Boolean).join(" · ");
}
