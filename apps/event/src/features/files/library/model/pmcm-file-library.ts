import { fileKind, type FileKind, type FileTone } from "@prism/ui/file-library";
import { EVENT_FILE_CATEGORIES, eventFileCategoryOf, type PrismFileRequirementItem, type PrismStoredObject, type PrismSupplierRequirementVersion } from "@prism/types";

/** Who a file came from, which is how PMCM works through an event's files. */
export type PmcmFileSource = "client" | "supplier" | "pmcm";
export type PmcmFileFilter = "all" | "review" | PmcmFileSource;

/** A file PMCM has not approved or rejected yet, and the requirement it was sent for. */
export type PmcmReviewEntry = {
  key: string;
  requirementLabel: string;
  documentId: string;
  objectId: string;
  fileName: string;
  sender: string;
  uploadedAt: string;
};

export type PmcmLibraryFile = {
  id: string;
  name: string;
  kind: FileKind;
  contentType: string;
  size: number | null;
  source: PmcmFileSource;
  from: string;
  /** The deliverable type PMCM chose, or the requirement the file was sent for. */
  label: string | null;
  addedAt: string;
  status: string;
  tone: FileTone;
  reviewReason?: string;
  /** Set while the file waits for PMCM's decision. */
  review?: PmcmReviewEntry;
  /** The last day the document is valid, when it has one. */
  expiresAt: string | null;
  /**
   * PMCM can delete a file it shared itself from Files. Client and supplier files are not deleted here: a wrong one is
   * rejected and sent again, and supplier evidence cannot be deleted at all. A file stored for a record, such as an
   * issued billing statement's PDF, stays: a wrong statement is corrected by issuing a new one.
   */
  deletable: boolean;
};

type RequirementFile = { item: PrismFileRequirementItem; version: PrismSupplierRequirementVersion; sender: string };

const VERSION_STATUS: Record<string, { status: string; tone: FileTone }> = {
  submitted: { status: "Waiting for review", tone: "attention" },
  approved: { status: "Approved", tone: "done" },
  rejected: { status: "Rejected", tone: "urgent" },
  replaced: { status: "Replaced", tone: "neutral" },
};

/** Every upload sent for a requirement, keyed by its stored file, with who sent it. */
function requirementFiles(items: PrismFileRequirementItem[]): Map<string, RequirementFile> {
  const files = new Map<string, RequirementFile>();
  for (const item of items) {
    for (const fulfilment of item.supplierFulfilments ?? []) {
      for (const version of fulfilment.versions ?? []) files.set(version.objectId, { item, version, sender: fulfilment.supplierName });
    }
    if (item.supplierFulfilments) continue;
    for (const version of item.versions ?? []) files.set(version.objectId, { item, version, sender: item.ownerRole === "client" ? "Client" : "Coordinator" });
  }
  return files;
}

/** The files waiting for PMCM's decision, oldest first: each is its sender's newest upload for the requirement. */
export function pmcmReviewQueue(items: PrismFileRequirementItem[]): PmcmReviewEntry[] {
  return [...requirementFiles(items).values()]
    .filter(({ version }) => version.status === "submitted")
    .map(({ item, version, sender }) => ({
      key: item.key, requirementLabel: item.label, documentId: version.documentId, objectId: version.objectId,
      fileName: version.fileName, sender, uploadedAt: version.uploadedAt,
    }))
    .sort((left, right) => left.uploadedAt.localeCompare(right.uploadedAt));
}

function sourceOf(object: PrismStoredObject): PmcmFileSource {
  if (object.uploaderActorRole === "client") return "client";
  if (object.uploaderActorRole === "supplier") return "supplier";
  return "pmcm";
}

const SOURCE_LABEL: Record<PmcmFileSource, string> = { client: "Client", supplier: "Supplier", pmcm: "PMCM" };

function fileStatus(object: PrismStoredObject, sent: RequirementFile | undefined): { status: string; tone: FileTone } {
  if (sent) return VERSION_STATUS[sent.version.status] ?? { status: sent.version.status, tone: "neutral" };
  if (object.usage === "event_deliverable") return { status: "Shared with client", tone: "neutral" };
  if (object.usage === "quote_request_attachment") return { status: "For suppliers only", tone: "neutral" };
  return { status: "Stored", tone: "neutral" };
}

type ReviewEntry = ReturnType<typeof pmcmReviewQueue>[number];

/** A file PMCM shared can be deleted from Library; files sent for a request stay with it. */
function isDeletable(object: PrismStoredObject, source: ReturnType<typeof sourceOf>, sent: RequirementFile | undefined): boolean {
  return source === "pmcm" && object.usage === "event_deliverable" && object.ownerRecordType === "event" && !sent;
}

/** What the file is: the request it was sent for, or a shared file's category. */
function fileLabel(object: PrismStoredObject, sent: RequirementFile | undefined): string | null {
  if (sent) return sent.item.label;
  return object.usage === "event_deliverable" ? EVENT_FILE_CATEGORIES[eventFileCategoryOf(object.logicalTarget)] : null;
}

/** One stored file as Library lists it: who sent it, for what, where its review stands, and whether PMCM can delete it. */
function libraryFile(object: PrismStoredObject, sent: RequirementFile | undefined, review: ReviewEntry | undefined): PmcmLibraryFile {
  const source = sourceOf(object);
  return {
    id: object.id,
    name: object.originalFileName,
    kind: fileKind(object.originalFileName, object.contentType),
    contentType: object.contentType,
    size: object.declaredByteSize || null,
    source,
    from: sent?.sender ?? SOURCE_LABEL[source],
    label: fileLabel(object, sent),
    addedAt: object.storedAt ?? object.createdAt,
    expiresAt: object.expiresAt ?? null,
    deletable: isDeletable(object, source, sent),
    ...fileStatus(object, sent),
    ...(sent?.version.reviewReason ? { reviewReason: sent.version.reviewReason } : {}),
    ...(review ? { review } : {}),
  };
}

/**
 * The event's stored files as one list: what PMCM shared, what the client sent and each supplier's files, with the
 * requirement each was sent for and where its review stands. Unfinished and failed uploads are kept apart.
 */
export function buildPmcmFileLibrary(objects: PrismStoredObject[], items: PrismFileRequirementItem[]) {
  const sentFiles = requirementFiles(items);
  const queue = new Map(pmcmReviewQueue(items).map((entry) => [entry.objectId, entry]));
  const files: PmcmLibraryFile[] = [];
  const unfinished: PrismStoredObject[] = [];
  for (const object of objects) {
    if (object.lifecycleState === "deleted") continue;
    if (object.lifecycleState !== "stored") { unfinished.push(object); continue; }
    files.push(libraryFile(object, sentFiles.get(object.id), queue.get(object.id)));
  }
  files.sort((left, right) => right.addedAt.localeCompare(left.addedAt));
  return { files, unfinished };
}

export function countPmcmFiles(files: PmcmLibraryFile[]): Record<PmcmFileFilter, number> {
  return {
    all: files.length,
    review: files.filter((file) => file.review).length,
    client: files.filter((file) => file.source === "client").length,
    supplier: files.filter((file) => file.source === "supplier").length,
    pmcm: files.filter((file) => file.source === "pmcm").length,
  };
}

export function filterPmcmFiles(files: PmcmLibraryFile[], filter: PmcmFileFilter, query: string) {
  const needle = query.trim().toLowerCase();
  return files.filter((file) => {
    const inFilter = filter === "all" || (filter === "review" ? Boolean(file.review) : file.source === filter);
    return inFilter && (!needle || `${file.name} ${file.from} ${file.label ?? ""}`.toLowerCase().includes(needle));
  });
}

/** UAT PRO-4: an event file PMCM can send with a quote request. */
export type QuoteRequestFileChoice = { id: string; name: string; size: number; audience: string };

const QUOTE_REQUEST_FILE_AUDIENCE: Partial<Record<PrismStoredObject["usage"], string>> = {
  event_deliverable: "Shared with client",
  client_document: "From the client",
  quote_request_attachment: "For suppliers only",
};

/** The event's own files and supplier-only uploads, newest first. Other parties' uploads and receipts never go to suppliers. */
export function quoteRequestFileChoices(objects: PrismStoredObject[]): QuoteRequestFileChoice[] {
  return objects
    .filter((object) => object.ownerRecordType === "event" && object.lifecycleState === "stored" && QUOTE_REQUEST_FILE_AUDIENCE[object.usage])
    .sort((left, right) => (right.storedAt ?? right.createdAt).localeCompare(left.storedAt ?? left.createdAt))
    .map((object) => ({ id: object.id, name: object.originalFileName, size: object.declaredByteSize, audience: QUOTE_REQUEST_FILE_AUDIENCE[object.usage]! }));
}
