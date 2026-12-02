import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { ApplyFileRequirementTemplateInput, BindFileRequirementUploadInput, CreateFileRequirementInput, PrismFileRequestReminded, PrismFileRequestRemoved, PrismFileRequirementItem, PrismFileRequirementTemplate, UpdateFileRequirementInput, UpsertFileRequirementTemplateInput } from '@prism/types';
import type { ReviewRequirementFileInput } from '@prism/types';

export type FileRequirementReminderReason = 'due_soon' | 'overdue' | 'rejected' | 'expiring' | 'expired';

export type FileRequirementReminder = {
  eventId: string;
  key: string;
  reason: FileRequirementReminderReason;
  recipient: string;
  idempotencyKey: string;
};

export interface FileRequirementCommands {
  createRequirement(eventId: string, input: CreateFileRequirementInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  updateRequirement(eventId: string, key: string, input: UpdateFileRequirementInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  sendReminders(eventId: string, actor: ResolvedEventOpsActor, now?: Date): Promise<{ reminders: FileRequirementReminder[] }>;
  listRequirementTemplates(actor: ResolvedEventOpsActor): Promise<PrismFileRequirementTemplate[]>;
  upsertRequirementTemplate(input: UpsertFileRequirementTemplateInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementTemplate>;
  applyRequirementTemplate(eventId: string, actor: ResolvedEventOpsActor, input?: ApplyFileRequirementTemplateInput): Promise<{ eventId: string; eventType: string; templateId: string; createdKeys: string[]; skippedExistingCount: number }>;
  bindRequirementUpload(eventId: string, key: string, input: BindFileRequirementUploadInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  reviewRequirementFile(eventId: string, key: string, input: ReviewRequirementFileInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  removeRequirement(eventId: string, key: string, actor: ResolvedEventOpsActor): Promise<PrismFileRequestRemoved>;
  remindRequest(eventId: string, key: string, actor: ResolvedEventOpsActor, now?: Date): Promise<PrismFileRequestReminded>;
  runReminderSweep(now?: Date): Promise<{ reminders: FileRequirementReminder[]; announced: number }>;
}
