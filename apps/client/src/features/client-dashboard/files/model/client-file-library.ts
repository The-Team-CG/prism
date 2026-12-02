import { fileKind, type FileKind } from "@prism/ui/file-library";
import { type PrismDocument, type PrismFileRequirementItem, type PrismStoredObject, type PrismSupplierRequirementVersion } from "@prism/types";
import type { ClientPortalView } from "../../workspace/model/client-dashboard-types";
import { formatStatusLabel } from "../../workspace/model/client-dashboard-view-rules";
import type { ClientRowTone } from "../../shared/client-list-ui";

export type ClientFileCategory = Exclude<Extract<ClientPortalView, `files-${string}`>, "files-all"> | "other";
export type ClientFileFilter = ClientFileCategory | "all";

export const CLIENT_FILE_CATEGORIES: ReadonlyArray<{ id: Exclude<ClientFileCategory, "other">; label: string; pattern: RegExp }> = [
  { id: "files-contracts", label: "Contracts", pattern: /contract|conforme|moa|nda|agreement/i },
  { id: "files-quotations", label: "Proposals & quotes", pattern: /quot|proposal|estimate/i },
  { id: "files-invoices-receipts", label: "Billing", pattern: /invoice|receipt|billing|statement|payment/i },
  { id: "files-event-layouts", label: "Layouts", pattern: /layout|floor/i },
];

export function clientFileCategory(text: string): ClientFileCategory {
  return CLIENT_FILE_CATEGORIES.find((category) => category.pattern.test(text))?.id ?? "other";
}

export function clientFileFilterForView(view: ClientPortalView | undefined): ClientFileFilter {
  return CLIENT_FILE_CATEGORIES.some((category) => category.id === view) ? (view as ClientFileFilter) : "all";
}

export type ClientLibraryFile = {
  id: string;
  name: string;
  kind: FileKind;
  contentType?: string;
  size: number | null;
  category: ClientFileCategory;
  addedBy: string;
  addedAt: string | null;
  status: string;
  tone: ClientRowTone;
  objectId?: string;
  requirementLabel?: string;
  requirementKey?: string;
  replaceable?: boolean;
  reviewReason?: string;
  versions?: PrismSupplierRequirementVersion[];
  eventId?: string;
  eventName?: string;
  isNew?: boolean;
  expiresAt?: string | null;
};

function uploaderLabel(role: string) {
  if (role === "client") return "You";
  if (role === "supplier") return "Supplier";
  return "PMCM";
}

function storedFileStatus(object: PrismStoredObject, requirement: PrismFileRequirementItem | undefined): Pick<ClientLibraryFile, "status" | "tone"> {
  if (object.lifecycleState === "failed") return { status: "Upload failed", tone: "urgent" };
  if (object.lifecycleState === "requested") return { status: "Uploading", tone: "neutral" };
  if (!requirement) return { status: object.usage === "event_deliverable" ? "Shared with you" : "Available", tone: "neutral" };
  if (requirement.validationStatus === "rejected") return { status: "Not accepted", tone: "urgent" };
  if (requirement.status === "approved" || requirement.status === "complete") return { status: "Approved", tone: "done" };
  return { status: "In review", tone: "attention" };
}

function documentTone(status: string): ClientRowTone {
  if (/reject|needs_update/i.test(status)) return "attention";
  if (/approved|confirmed|verified/i.test(status)) return "done";
  return "neutral";
}

function requirementFields(requirement: PrismFileRequirementItem | undefined): Partial<ClientLibraryFile> {
  if (!requirement) return {};
  return {
    requirementLabel: requirement.label,
    requirementKey: requirement.key,
    replaceable: requirement.origin === "custom" && requirement.ownerRole === "client" && requirement.status !== "approved",
    reviewReason: requirement.validationStatus === "rejected" ? requirement.reviewReason : undefined,
    versions: requirement.versions,
  };
}

function replacedFields(replaced: { requirement: PrismFileRequirementItem; version: PrismSupplierRequirementVersion }): Partial<ClientLibraryFile> {
  return {
    status: "Replaced",
    tone: "neutral",
    requirementLabel: replaced.requirement.label,
    reviewReason: replaced.version.reviewReason,
    versions: replaced.requirement.versions,
  };
}

export function buildClientFileLibrary(objects: PrismStoredObject[], documents: PrismDocument[], requirements: PrismFileRequirementItem[]): ClientLibraryFile[] {
  const requirementByObject = new Map(requirements.filter((item) => item.uploadedObjectId).map((item) => [item.uploadedObjectId!, item]));
  const replacedByObject = new Map(requirements.flatMap((requirement) => (requirement.versions ?? [])
    .filter((version) => version.objectId !== requirement.uploadedObjectId)
    .map((version) => [version.objectId, { requirement, version }] as const)));
  const recordByStoredName = new Map(documents.filter((document) => document.generatedFileName).map((document) => [document.generatedFileName!.toLowerCase(), document]));
  const stored = objects
    .filter((object) => object.lifecycleState !== "deleted")
    .map((object): ClientLibraryFile => {
      const requirement = requirementByObject.get(object.id);
      const replaced = requirement ? undefined : replacedByObject.get(object.id);
      const record = recordByStoredName.get(object.originalFileName.toLowerCase());
      const kind = object.usage === "signed_conforme" ? "conforme" : record?.type ?? "";
      const label = requirement?.label ?? replaced?.requirement.label ?? "";
      return {
        id: object.id,
        name: record?.fileName ?? object.originalFileName,
        kind: fileKind(object.originalFileName, object.contentType),
        contentType: object.contentType,
        size: object.declaredByteSize || null,
        category: clientFileCategory(`${object.originalFileName} ${label} ${kind} ${object.ownerRecordType.replaceAll("_", " ")}`),
        addedBy: uploaderLabel(object.uploaderActorRole),
        addedAt: object.storedAt ?? object.createdAt,
        ...storedFileStatus(object, requirement),
        objectId: object.lifecycleState === "stored" ? object.id : undefined,
        expiresAt: object.expiresAt ?? null,
        ...requirementFields(requirement),
        ...(replaced ? replacedFields(replaced) : {}),
      };
    });
  const storedNames = new Set([...stored.map((file) => file.name), ...objects.map((object) => object.originalFileName)].map((name) => name.toLowerCase()));
  const records = documents
    .filter((document) => !storedNames.has(document.fileName.toLowerCase()) && !storedNames.has((document.generatedFileName ?? "").toLowerCase()))
    .map((document): ClientLibraryFile => ({
      id: document.id,
      name: document.fileName,
      kind: fileKind(document.fileName),
      size: null,
      category: clientFileCategory(`${document.type} ${document.fileName}`),
      addedBy: "PMCM",
      addedAt: document.uploadedAt || null,
      status: formatStatusLabel(document.status),
      tone: documentTone(document.status),
    }));
  return [...stored, ...records].sort((left, right) => String(right.addedAt ?? "").localeCompare(String(left.addedAt ?? "")));
}

export function countClientFiles(files: ClientLibraryFile[]): Record<ClientFileFilter, number> {
  const counts = { all: files.length, other: 0 } as Record<ClientFileFilter, number>;
  for (const category of CLIENT_FILE_CATEGORIES) counts[category.id] = 0;
  for (const file of files) counts[file.category] += 1;
  return counts;
}

export function filterClientLibrary(files: ClientLibraryFile[], filter: ClientFileFilter, query: string): ClientLibraryFile[] {
  const needle = query.trim().toLowerCase();
  return files.filter((file) => (filter === "all" || file.category === filter) && (!needle || `${file.name} ${file.requirementLabel ?? ""}`.toLowerCase().includes(needle)));
}

export type ClientFileSort = { key: "date" | "name"; direction: "asc" | "desc" };

export function sortClientLibrary(files: ClientLibraryFile[], sort: ClientFileSort): ClientLibraryFile[] {
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...files].sort((left, right) =>
    sort.key === "name"
      ? sign * left.name.localeCompare(right.name, undefined, { numeric: true, sensitivity: "base" })
      : sign * String(left.addedAt ?? "").localeCompare(String(right.addedAt ?? "")));
}

export function isNewClientFile(file: Pick<ClientLibraryFile, "addedBy" | "addedAt">, lastSeen: string | null) {
  if (!lastSeen || !file.addedAt || file.addedBy === "You") return false;
  return new Date(file.addedAt).getTime() > new Date(lastSeen).getTime();
}

export function clientAccountFiles(objects: PrismStoredObject[], eventNames: ReadonlyMap<string, string>): ClientLibraryFile[] {
  const eventOf = new Map(objects.map((object) => [object.id, object.eventId]));
  const files = buildClientFileLibrary(objects, [], []).map((file) => {
    const eventId = eventOf.get(file.id);
    return { ...file, eventId, eventName: (eventId && eventNames.get(eventId)) || "Event" };
  });
  return sortClientLibrary(files, { key: "date", direction: "desc" });
}

export function clientArchiveEntries(files: ClientLibraryFile[]) {
  const label = (category: ClientFileCategory) => CLIENT_FILE_CATEGORIES.find((entry) => entry.id === category)?.label ?? "Other";
  return files.flatMap((file) => (file.objectId ? [{ objectId: file.objectId, name: file.name, folder: label(file.category), size: file.size ?? 0 }] : []));
}

export const CLIENT_ARCHIVE_WARNING_BYTES = 300 * 1024 * 1024;

export function clientArchiveTotalBytes(entries: ReadonlyArray<{ size: number }>) {
  return entries.reduce((total, entry) => total + entry.size, 0);
}

export function clientFilesFromPmcm(objects: PrismStoredObject[], documents: PrismDocument[], eventNames: ReadonlyMap<string, string>): ClientLibraryFile[] {
  const files = [...eventNames.keys()].flatMap((eventId) =>
    buildClientFileLibrary(objects.filter((object) => object.eventId === eventId), documents.filter((document) => document.eventId === eventId), [])
      .filter((file) => file.addedBy === "PMCM")
      .map((file) => ({ ...file, eventId, eventName: eventNames.get(eventId) })));
  return sortClientLibrary(files, { key: "date", direction: "desc" });
}
