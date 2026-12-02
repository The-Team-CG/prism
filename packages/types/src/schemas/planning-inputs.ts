import { z } from "zod";
import { prismCalendarDateKey } from "../coordinator-focus.js";


export const PLANNING_MAX_ITEMS = 200;
export const PLANNING_MIN_OFFSET_DAYS = -730;
export const PLANNING_MAX_OFFSET_DAYS = 365;

export const PLAN_ITEM_STATUSES = ["open", "done", "skipped"] as const;
export const planItemStatusSchema = z.enum(PLAN_ITEM_STATUSES);
export type PlanItemStatus = z.infer<typeof planItemStatusSchema>;

const idSchema = z.string().trim().min(1).max(200);

function isRealDateKey(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-11-30").refine(isRealDateKey, "Must be a real date");
export const planningItemKeySchema = z.string().trim().regex(/^[a-z][a-z0-9-]{0,39}$/, "Use lowercase letters, numbers and dashes, starting with a letter");

export const planningTemplateItemSchema = z.object({
  key: planningItemKeySchema,
  title: z.string().trim().min(1, "Give the task a title").max(120),
  ownerRole: z.string().trim().min(1, "Say who owns it").max(60),
  offsetDays: z.number().int().min(PLANNING_MIN_OFFSET_DAYS).max(PLANNING_MAX_OFFSET_DAYS),
  dependsOn: planningItemKeySchema.nullable(),
  notes: z.string().trim().max(500),
}).strict();
export type PlanningTemplateItemInput = z.infer<typeof planningTemplateItemSchema>;

export interface PlanningItemIssue {
  index: number;
  field: "key" | "dependsOn";
  message: string;
}

type PlanningItemShape = Pick<PlanningTemplateItemInput, "key" | "dependsOn" | "offsetDays">;

export function planningItemIssues(items: readonly PlanningItemShape[]): PlanningItemIssue[] {
  const byKey = new Map<string, PlanningItemShape>();
  const issues: PlanningItemIssue[] = [];
  items.forEach((item, index) => {
    if (byKey.has(item.key)) issues.push({ index, field: "key", message: "Another task already uses this key" });
    else byKey.set(item.key, item);
  });
  items.forEach((item, index) => {
    const issue = dependencyIssue(item, byKey);
    if (issue) issues.push({ index, field: "dependsOn", message: issue });
  });
  return issues;
}

function dependencyIssue(item: PlanningItemShape, byKey: Map<string, PlanningItemShape>): string | null {
  if (item.dependsOn === null) return null;
  if (item.dependsOn === item.key) return "A task cannot wait for itself";
  const dependency = byKey.get(item.dependsOn);
  if (!dependency) return "Waits for a task that is not in this template";
  if (dependency.offsetDays > item.offsetDays) return "Is due before the task it waits for";
  return waitsInALoop(item, byKey) ? "Tasks waiting on each other form a loop" : null;
}

function waitsInALoop(start: PlanningItemShape, byKey: Map<string, PlanningItemShape>): boolean {
  const seen = new Set<string>([start.key]);
  for (let next = start.dependsOn; next !== null; next = byKey.get(next)?.dependsOn ?? null) {
    if (seen.has(next)) return true;
    seen.add(next);
  }
  return false;
}

const planningItemsSchema = z.array(planningTemplateItemSchema).min(1, "Add at least one task").max(PLANNING_MAX_ITEMS).superRefine((items, context) => {
  for (const issue of planningItemIssues(items)) context.addIssue({ code: "custom", path: [issue.index, issue.field], message: issue.message });
});

export const createPlanningTemplateSchema = z.object({
  name: z.string().trim().min(1, "Name the template").max(80),
  description: z.string().trim().max(300),
  items: planningItemsSchema,
}).strict();
export type CreatePlanningTemplateInput = z.infer<typeof createPlanningTemplateSchema>;

export const publishPlanningTemplateVersionSchema = z.object({
  changeNote: z.string().trim().max(300),
  items: planningItemsSchema,
}).strict();
export type PublishPlanningTemplateVersionInput = z.infer<typeof publishPlanningTemplateVersionSchema>;

export const previewEventPlanSchema = z.object({
  templateId: idSchema,
  version: z.number().int().min(1).optional(),
}).strict();
export type PreviewEventPlanInput = z.infer<typeof previewEventPlanSchema>;

export const applyEventPlanSchema = z.object({
  templateId: idSchema,
  version: z.number().int().min(1),
  previewToken: z.string().trim().min(8).max(128),
}).strict();
export type ApplyEventPlanInput = z.infer<typeof applyEventPlanSchema>;

export const updateEventPlanItemSchema = z.object({
  status: planItemStatusSchema.optional(),
  title: z.string().trim().min(1).max(120).optional(),
  ownerRole: z.string().trim().min(1).max(60).optional(),
  ownerName: z.string().trim().max(80).optional(),
  dueDate: dateKeySchema.optional(),
  notes: z.string().trim().max(500).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Change at least one thing");
export type UpdateEventPlanItemInput = z.infer<typeof updateEventPlanItemSchema>;

export function addDaysToDateKey(dateKey: string, days: number): string {
  const moved = new Date(`${dateKey}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

export function planningEventDateKey(eventDate: string | Date): string {
  return prismCalendarDateKey(new Date(eventDate));
}

export function planningDueDate(eventDateKey: string, offsetDays: number): string {
  return addDaysToDateKey(eventDateKey, offsetDays);
}
