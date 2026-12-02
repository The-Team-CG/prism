import { PRISM_SESSION_STORAGE_KEYS, readPrismSession, savePrismSession, clearPrismSession } from "@prism/types";
import { INITIAL_INQUIRY_FORM, type InquiryForm } from "./inquiry-submit-types";

export type LocalInquiryDraft = { token: string; form: InquiryForm };

export function newDraftToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function readLocalDraft(): LocalInquiryDraft | null {
  const draft = readPrismSession<LocalInquiryDraft>(PRISM_SESSION_STORAGE_KEYS.inquiryDraft);
  return draft?.token && draft.form ? draft : null;
}

export function saveLocalDraft(draft: LocalInquiryDraft) {
  savePrismSession(PRISM_SESSION_STORAGE_KEYS.inquiryDraft, draft);
}

export function clearLocalDraft() {
  clearPrismSession(PRISM_SESSION_STORAGE_KEYS.inquiryDraft);
}

export function hasDraftContent(form: InquiryForm): boolean {
  return (Object.keys(INITIAL_INQUIRY_FORM) as Array<keyof InquiryForm>).some((key) => key !== "privacyNoticeVersion" && form[key] !== INITIAL_INQUIRY_FORM[key]);
}

export function serverDraftAllowed(form: InquiryForm): boolean {
  return form.privacyConsentAccepted && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
}

export function draftPayload(form: InquiryForm): Record<string, string | boolean> {
  return Object.fromEntries(Object.entries(form).map(([key, value]) => [key, typeof value === "boolean" ? value : String(value).slice(0, 2_000)]));
}

export function formFromPayload(payload: Record<string, string | boolean>): InquiryForm {
  const form: InquiryForm = { ...INITIAL_INQUIRY_FORM };
  for (const key of Object.keys(INITIAL_INQUIRY_FORM) as Array<keyof InquiryForm>) {
    const value = payload[key];
    if (typeof value === typeof INITIAL_INQUIRY_FORM[key]) (form as Record<string, string | boolean>)[key] = value as string | boolean;
  }
  return { ...form, privacyNoticeVersion: INITIAL_INQUIRY_FORM.privacyNoticeVersion };
}
