import type {
  ApplyEventPlanInput,
  CreatePlanningTemplateInput,
  DateChangeImpactQuery,
  PreviewEventPlanInput,
  PrismDateChangeImpact,
  PrismEventPlanItem,
  PrismPlanApplyResult,
  PrismPlanPreview,
  PrismPlanningTemplate,
  PrismPlanningTemplateSummary,
  PublishPlanningTemplateVersionInput,
  SyncEventPlanInput,
  UpdateEventPlanItemInput,
} from "@prism/types";
import type { EventOpsReadInit } from "./primitives";

export interface EventOpsPlanningContract {
  planning: {
    listTemplates(init?: EventOpsReadInit): Promise<PrismPlanningTemplateSummary[]>;
    template(templateId: string, init?: EventOpsReadInit): Promise<PrismPlanningTemplate>;
    createTemplate(input: CreatePlanningTemplateInput): Promise<PrismPlanningTemplate>;
    publishTemplateVersion(templateId: string, input: PublishPlanningTemplateVersionInput): Promise<PrismPlanningTemplate>;
    archiveTemplate(templateId: string): Promise<PrismPlanningTemplate>;
    restoreTemplate(templateId: string): Promise<PrismPlanningTemplate>;
    eventPlan(eventId: string, init?: EventOpsReadInit): Promise<PrismEventPlanItem[]>;
    previewPlan(eventId: string, input: PreviewEventPlanInput): Promise<PrismPlanPreview>;
    applyPlan(eventId: string, input: ApplyEventPlanInput): Promise<PrismPlanApplyResult>;
    updatePlanItem(eventId: string, itemId: string, input: UpdateEventPlanItemInput): Promise<PrismEventPlanItem>;
    dateChangeImpact(eventId: string, query: DateChangeImpactQuery, init?: EventOpsReadInit): Promise<PrismDateChangeImpact>;
    syncPlan(eventId: string, input: SyncEventPlanInput): Promise<PrismPlanApplyResult>;
  };
}
