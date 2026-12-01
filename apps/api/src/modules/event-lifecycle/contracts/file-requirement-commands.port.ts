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

/** PMCM-owned writes for the event file requirements matrix. */
export interface FileRequirementCommands {
  createRequirement(eventId: string, input: CreateFileRequirementInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  updateRequirement(eventId: string, key: string, input: UpdateFileRequirementInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  /** Queue reminders for one event after an explicit PMCM action. */
  sendReminders(eventId: string, actor: ResolvedEventOpsActor, now?: Date): Promise<{ reminders: FileRequirementReminder[] }>;
  listRequirementTemplates(actor: ResolvedEventOpsActor): Promise<PrismFileRequirementTemplate[]>;
  upsertRequirementTemplate(input: UpsertFileRequirementTemplateInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementTemplate>;
  applyRequirementTemplate(eventId: string, actor: ResolvedEventOpsActor, input?: ApplyFileRequirementTemplateInput): Promise<{ eventId: string; eventType: string; templateId: string; createdKeys: string[]; skippedExistingCount: number }>;
  bindRequirementUpload(eventId: string, key: string, input: BindFileRequirementUploadInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  reviewRequirementFile(eventId: string, key: string, input: ReviewRequirementFileInput, actor: ResolvedEventOpsActor): Promise<PrismFileRequirementItem>;
  /** Takes back a file PMCM asked for; files already sent stay on the event. */
  removeRequirement(eventId: string, key: string, actor: ResolvedEventOpsActor): Promise<PrismFileRequestRemoved>;
  /** Reminds whoever has not sent a requested file yet, at most once a day each. */
  remindRequest(eventId: string, key: string, actor: ResolvedEventOpsActor, now?: Date): Promise<PrismFileRequestReminded>;
  /** Tells senders about new requests, and queues reminders for required items due soon, overdue, rejected or expiring. */
  runReminderSweep(now?: Date): Promise<{ reminders: FileRequirementReminder[]; announced: number }>;
}
