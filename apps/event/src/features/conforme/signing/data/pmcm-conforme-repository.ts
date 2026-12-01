import type { PrepareConformeInput, PrismConformeDraft, PrismConformeExecution } from "@prism/types";
import { PrismApiError, uploadStorageObject } from "@prism/api-client";
import { apiUrl, eventApi, pmcmApi, storedEventAccessToken } from "@/lib/prism-api";

export const pmcmConformeRepository = {
  draft(inquiryId: string): Promise<PrismConformeDraft> {
    return pmcmApi.conforme.draft({ params: { inquiryId } });
  },

  /** The latest version, or null before PMCM prepares the first one. */
  async latest(inquiryId: string): Promise<PrismConformeExecution | null> {
    try {
      return await pmcmApi.conforme.latest({ params: { inquiryId } });
    } catch (error) {
      if (error instanceof PrismApiError && error.status === 404) return null;
      throw error;
    }
  },

  prepare(inquiryId: string, input: PrepareConformeInput): Promise<PrismConformeExecution> {
    return pmcmApi.conforme.prepare({ params: { inquiryId }, body: input });
  },

  /** The latest version as PMCM's PDF: signed, or ready to print for signing by hand. */
  async latestPdf(inquiryId: string): Promise<{ blob: Blob; fileName: string }> {
    const response = await fetch(apiUrl(`/api/inquiries/${encodeURIComponent(inquiryId)}/conforme-executions/latest/pdf`), {
      credentials: "include",
      headers: storedEventAccessToken() ? { Authorization: `Bearer ${storedEventAccessToken()}` } : {},
    });
    if (response.status === 404) throw new Error("Prepare the conforme before downloading its PDF.");
    if (!response.ok) throw new Error("Unable to download the conforme PDF.");
    const fileName = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "conforme.pdf";
    return { blob: await response.blob(), fileName };
  },

  /** Stores the client's signed copy on the event and confirms it, which completes the conforme. */
  async uploadSignedScan(inquiryId: string, file: File) {
    const { eventId } = await eventApi.inquiries.existingPreConformeWorkspace(inquiryId);
    if (!eventId) throw new Error("This inquiry has no event workspace yet.");
    const stored = await uploadStorageObject(file, {
      eventId,
      ownerRecordType: "event",
      ownerRecordId: eventId,
      logicalTarget: `client-upload:${eventId}:${crypto.randomUUID()}`,
      usage: "signed_conforme",
    }, { authToken: storedEventAccessToken() });
    await eventApi.inquiries.uploadConforme(inquiryId, {
      type: "signed_conforme",
      fileName: file.name,
      mimeType: file.type || "application/pdf",
      sizeBytes: file.size,
      storageObjectId: stored.id,
    });
  },
};
