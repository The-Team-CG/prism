import { z } from "zod";


const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-20").refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Must be a real date");

export const dateChangeImpactQuerySchema = z.object({
  newDate: dateKeySchema.optional(),
}).strict();
export type DateChangeImpactQuery = z.infer<typeof dateChangeImpactQuerySchema>;

export const syncEventPlanTemplateSchema = z.object({
  templateId: z.string().trim().min(1).max(200),
  version: z.number().int().min(1),
  previewToken: z.string().trim().min(8).max(128),
}).strict();

export const syncEventPlanSchema = z.object({
  templates: z.array(syncEventPlanTemplateSchema).min(1).max(20),
}).strict();
export type SyncEventPlanInput = z.infer<typeof syncEventPlanSchema>;
