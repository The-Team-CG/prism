import { parseContract, prepareConformeSchema, type PrepareConformeInput } from "@prism/types";
import { pmcmConformeRepository } from "../data/pmcm-conforme-repository";
import { saveFile } from "@prism/ui/save-file";

export const loadConformeDraft = (inquiryId: string) => pmcmConformeRepository.draft(inquiryId);

export const loadLatestConforme = (inquiryId: string) => pmcmConformeRepository.latest(inquiryId);

export function prepareConforme(inquiryId: string, input: PrepareConformeInput) {
  return pmcmConformeRepository.prepare(inquiryId, parseContract(prepareConformeSchema, input, "Conforme"));
}

export async function downloadConformePdf(inquiryId: string) {
  saveFile(await pmcmConformeRepository.latestPdf(inquiryId));
}

export const uploadSignedConformeScan = (inquiryId: string, file: File) => pmcmConformeRepository.uploadSignedScan(inquiryId, file);
