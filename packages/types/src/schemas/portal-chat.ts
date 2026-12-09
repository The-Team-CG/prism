import { z } from "zod";
import { nonEmptyStringSchema } from "./common.js";
import { PRISM_CHAT_LIMITS, prismChatAnswerSchema, prismChatRowSchema } from "./prism-chat.js";

export const PORTAL_CHAT_AUDIENCES = ["client", "supplier", "guest", "public"] as const;
export const portalChatAudienceSchema = z.enum(PORTAL_CHAT_AUDIENCES);
export type PortalChatAudience = z.infer<typeof portalChatAudienceSchema>;

export const PORTAL_CHAT_LIMITS = {
  questionsPerHour: { client: 30, supplier: 30, guest: 40, public: 10 },
  guestQuestionsPerHourPerEvent: 300,
  publicQuestionsPerHourOverall: 200,
  failedGuestCodesPerHour: 30,
  toolCalls: 4,
  rowsPerPack: 30,
} as const;

export const PORTAL_CHAT_PACKS = ["guide", "my_inquiries", "my_events", "my_payments", "my_quote_requests", "my_bookings", "event_info", "programme"] as const;
export const portalChatPackSchema = z.enum(PORTAL_CHAT_PACKS);
export type PortalChatPack = z.infer<typeof portalChatPackSchema>;

export const PORTAL_CHAT_AUDIENCE_PACKS = {
  client: ["guide", "my_inquiries", "my_events", "my_payments"],
  supplier: ["guide", "my_quote_requests", "my_bookings"],
  guest: ["guide", "event_info", "programme"],
  public: ["guide"],
} as const satisfies Record<PortalChatAudience, readonly PortalChatPack[]>;

export const PORTAL_CHAT_CONTACTS = ["pmcm_messages", "send_inquiry", "event_staff"] as const;
export const portalChatContactSchema = z.enum(PORTAL_CHAT_CONTACTS);
export type PortalChatContact = z.infer<typeof portalChatContactSchema>;

export const PORTAL_CHAT_AUDIENCE_CONTACT = {
  client: "pmcm_messages",
  supplier: "pmcm_messages",
  guest: "event_staff",
  public: "send_inquiry",
} as const satisfies Record<PortalChatAudience, PortalChatContact>;

const chatTurnSchema = z.object({
  question: nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.questionChars),
  answer: nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.answerChars),
}).strict();

export const portalChatInputSchema = z.object({
  question: z.string().trim().min(3).max(PRISM_CHAT_LIMITS.questionChars),
  history: z.array(chatTurnSchema).max(PRISM_CHAT_LIMITS.historyTurns),
  audience: portalChatAudienceSchema,
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  contact: portalChatContactSchema,
}).strict();
export type PortalChatInput = z.infer<typeof portalChatInputSchema>;

const chatRefSchema = z.string().regex(/^[a-z]\d{1,3}$/);
const alertToneSchema = z.enum(["urgent", "heads_up"]);

export const portalChatModelPartSchemas = {
  Text: z.object({ text: nonEmptyStringSchema.max(PRISM_CHAT_LIMITS.answerChars) }).strict(),
  Alert: z.object({ tone: alertToneSchema, text: nonEmptyStringSchema.max(300) }).strict(),
  Records: z.object({ title: nonEmptyStringSchema.max(120), refs: z.array(chatRefSchema).min(1).max(PRISM_CHAT_LIMITS.rowsPerBlock) }).strict(),
  Checklist: z.object({ title: nonEmptyStringSchema.max(120), items: z.array(nonEmptyStringSchema.max(200)).min(1).max(6) }).strict(),
  Contact: z.object({ reason: nonEmptyStringSchema.max(200) }).strict(),
  FollowUps: z.object({ options: z.array(nonEmptyStringSchema.max(120)).min(1).max(3) }).strict(),
} as const;
export type PortalChatModelPartName = keyof typeof portalChatModelPartSchemas;
export type PortalChatModelPart = {
  [K in PortalChatModelPartName]: { name: K; props: z.infer<(typeof portalChatModelPartSchemas)[K]> };
}[PortalChatModelPartName];

export const portalChatPartSchemas = {
  Text: z.object({ text: z.string() }),
  Alert: z.object({ tone: alertToneSchema, text: z.string() }),
  Limit: z.object({ text: z.string() }),
  Records: z.object({ title: z.string(), rows: z.array(prismChatRowSchema) }),
  Checklist: z.object({ title: z.string(), items: z.array(z.string()) }),
  Contact: z.object({ reason: z.string() }),
  FollowUps: z.object({ options: z.array(z.string()) }),
} as const;
export type PortalChatPartName = keyof typeof portalChatPartSchemas;
export type PortalChatPart = {
  [K in PortalChatPartName]: { name: K; props: z.infer<(typeof portalChatPartSchemas)[K]> };
}[PortalChatPartName];

export const portalChatAnswerSchema = prismChatAnswerSchema.omit({ mode: true });
export type PortalChatAnswer = z.infer<typeof portalChatAnswerSchema>;

export const portalChatStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("preview"), program: z.string() }),
  z.object({ type: z.literal("answer"), answer: portalChatAnswerSchema }),
]);
export type PortalChatStreamEvent = z.infer<typeof portalChatStreamEventSchema>;
