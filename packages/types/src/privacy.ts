import { PRISM_PRIVACY_NOTICE } from "./privacy-notice.js";

export const PRISM_PRIVACY_NOTICE_VERSION = PRISM_PRIVACY_NOTICE.version;

export const PRISM_PRIVACY_NOTICE_REQUIRED_CODE = "privacy_notice_required";

export function privacyNoticeRequired(acknowledgedVersion: string | null | undefined): boolean {
  return acknowledgedVersion !== PRISM_PRIVACY_NOTICE_VERSION;
}
