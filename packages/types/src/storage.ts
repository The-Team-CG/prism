import type { StorageUsage } from "./schemas/storage.js";
export type { StorageUsage } from "./schemas/storage.js";

export interface PrismStoredObject {
  id: string;
  eventId: string;
  ownerRecordType: string;
  ownerRecordId: string;
  logicalTarget: string;
  usage: StorageUsage;
  originalFileName: string;
  contentType: string;
  declaredByteSize: number;
  checksumSha256: string;
  uploaderActorId?: string;
  uploaderActorRole: string;
  lifecycleState: "requested" | "stored" | "failed" | "deleted";
  providerName?: string | null;
  providerObjectKey?: string | null;
  /** Provider failure detail; PMCM-only, so non-PMCM lists omit it. */
  failureReason?: string | null;
  requestedAt: string;
  storedAt: string | null;
  failedAt: string | null;
  deletedAt: string | null;
  /** The last day the document is valid, when it has one (a permit, insurance or registration). */
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrismStorageUploadLocation {
  providerName: string;
  providerObjectKey: string;
  uploadUrl: string;
  expiresAt: string;
}

export type PrismStorageUploadRequestResult =
  | { status: "ready"; object: PrismStoredObject; location: PrismStorageUploadLocation }
  | { status: "stored"; object: PrismStoredObject }
  | { status: "failed"; object: PrismStoredObject; reason: string };

export interface PrismStorageDownloadAuthorization {
  providerName: string;
  providerObjectKey: string;
  downloadUrl: string;
  expiresAt: string;
  fileName: string;
  contentType: string;
  byteSize: number;
}

/**
 * UAT 7.3: the file types a client may upload to an event, matching the API's `client_document` rule. Shown beside the
 * upload button before a file is chosen, used as the picker's `accept`, and checked on drag and drop.
 */
export const CLIENT_DOCUMENT_UPLOAD_EXTENSIONS = ["pdf", "docx", "xlsx", "jpg", "jpeg", "png"] as const;
export const CLIENT_DOCUMENT_UPLOAD_MAX_MB = 25;

/** `.pdf,.docx,…` for an `<input type="file" accept>`. */
export function uploadAcceptAttribute(extensions: readonly string[]): string {
  return extensions.map((extension) => `.${extension}`).join(",");
}

/** `.pdf, .docx, .xlsx, .jpg, .jpeg, .png` for people to read. */
export function uploadExtensionsLabel(extensions: readonly string[]): string {
  return extensions.map((extension) => `.${extension}`).join(", ");
}

/** Whether a file name ends in one of the accepted extensions. */
export function hasAcceptedUploadExtension(fileName: string, extensions: readonly string[]): boolean {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return fileName.includes(".") && extensions.includes(extension);
}
