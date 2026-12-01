import { parseContract, prepareConformeSchema, type PrepareConformeInput } from "@prism/types";
import { pmcmConformeRepository } from "../data/pmcm-conforme-repository";

export const loadConformeDraft = (inquiryId: string) => pmcmConformeRepository.draft(inquiryId);

export const loadLatestConforme = (inquiryId: string) => pmcmConformeRepository.latest(inquiryId);

/** Builds the next version from the approved proposal and signs it for PMCM; the client is asked to sign. */
export function prepareConforme(inquiryId: string, input: PrepareConformeInput) {
  return pmcmConformeRepository.prepare(inquiryId, parseContract(prepareConformeSchema, input, "Conforme"));
}

/** Saves the latest version as a PDF, to send or to print for signing by hand. */
export async function downloadConformePdf(inquiryId: string) {
  const { blob, fileName } = await pmcmConformeRepository.latestPdf(inquiryId);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** The client signed the printed PDF: the scan completes the conforme. */
export const uploadSignedConformeScan = (inquiryId: string, file: File) => pmcmConformeRepository.uploadSignedScan(inquiryId, file);
