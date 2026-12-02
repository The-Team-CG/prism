import { z } from "zod";
import { PRISM_PRIVACY_NOTICE_VERSION } from "../privacy.js";

export const PRIVACY_NOTICE_CHANGED_MESSAGE = "The privacy notice has changed. Review it and try again.";

export const privacyNoticeVersionSchema = z
  .string()
  .refine((value) => value === PRISM_PRIVACY_NOTICE_VERSION, PRIVACY_NOTICE_CHANGED_MESSAGE);

export const privacyConsentSchema = z.object({
  privacyConsentAccepted: z.literal(true),
  privacyNoticeVersion: privacyNoticeVersionSchema,
  marketingConsentAccepted: z.boolean().optional(),
});

export type PrivacyConsentInput = z.infer<typeof privacyConsentSchema>;

export const isoDateStringSchema = z
  .string()
  .trim()
  .refine(
    (value) => /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(value) || !Number.isNaN(Date.parse(value)),
    "Expected ISO date (YYYY-MM-DD) or datetime",
  );

export const nonEmptyStringSchema = z.string().trim().min(1);

export const optionalTrimmedStringSchema = z.string().trim().optional();

export const uploadMetadataSchema = z.object({
  fileName: nonEmptyStringSchema,
  mimeType: z.string().trim().optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
});
export type UploadMetadataInput = z.infer<typeof uploadMetadataSchema>;

export const prismJsonRecordSchema = z.record(z.string(), z.unknown());
export const prismEmailAddressSchema = z.email();
