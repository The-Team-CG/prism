import { z } from "zod";


export const updateNotificationPreferencesSchema = z.object({ viberEnabled: z.boolean() }).strict();
export type UpdateNotificationPreferencesInput = z.infer<typeof updateNotificationPreferencesSchema>;

export const VIBER_LINK_CODE_MINUTES = 15;

export interface PrismNotificationPreferences {
  email: string;
  emailDelivery: "external" | "captured" | "unavailable";
  viberConfigured: boolean;
  viberLinked: boolean;
  viberEnabled: boolean;
  viberLinkedAt: string | null;
}

export interface PrismViberLink {
  deepLink: string;
  code: string;
  expiresAt: string;
}

export const endOfDayRecapSendResultSchema = z.object({
  status: z.enum(["queued", "no_activity"]),
  day: z.string(),
  actions: z.number().int().nonnegative(),
  recipient: z.string(),
});
export type EndOfDayRecapSendResult = z.infer<typeof endOfDayRecapSendResultSchema>;
