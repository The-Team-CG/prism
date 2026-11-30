import { Inject, Injectable, BadRequestException, ConflictException, ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import type { OpsDocument, OpsEvent, OpsInquiry, OpsInquiryMerge, Prisma } from '@prisma/client';
import { PrismaService } from '@prism/kernel/database';
import { INQUIRY_EDIT_WINDOW_HOURS, prismCalendarDateKey, storedInquiryDeclineReason, type ClientLanguage, type PrismClientPortalStatus, type SetClientLanguageInput, type EditPublicInquiryInput, type MergeInquiryInput, type PrismAccountInvitationOutcome, type PrismCompanyNameChange, type PrismPublicInquiryEdit, type SetInquiryIntakePathInput, type UpdateInquiryCompanyNameInput } from '@prism/types';
import {
  ACCOUNT_PROVISIONING,
  type AccountInvitationActor,
  type AccountProvisioningPort,
} from '@prism/contexts/identity-access/account-invitation-reference';
import {
  inquiryOrganizationKey,
  isDeterministicHighFitInquiry,
  resolveInquiryMergeBasis,
  type InquiryMatchBasis,
} from '../../domain/inquiry-triage.policy';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PRISM_PORTAL_URLS, type PrismPortalUrls } from '@prism/kernel/shared';
import { AuditActionType, AuditCategory, OpsUserRole, PortalInvitationStatus, WorkflowCommandService } from '@prism/kernel/event-core';
import { NOTIFICATION_OUTBOX_WRITER, type NotificationOutboxWriter, writeNotification } from '@prism/contexts/platform-ops';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import { claimConformeReminderWindow } from './conforme-reminder-window';
import { mapInquirySummary } from './inquiry.mappers';
import { conformeReminderText, inquiryAcceptedText, inquiryDeclinedText, inquiryReceivedText } from '../../domain/client-message-templates';

export type CreateInquiryInput = {
  clientName: string;
  companyName?: string;
  email: string;
  eventName: string;
  eventType?: string;
  eventDate: string;
  clientType?: string;
  source?: string;
  channel?: string;
  referralDetails?: string;
  message?: string;
  seatingArrangement?: string;
  stagePosition?: string;
  setupNotes?: string;
  privacyConsentAccepted?: boolean;
  privacyNoticeVersion?: string;
  marketingConsentAccepted?: boolean;
};

export type UpdateInquiryStatusInput = {
  status: string;
  declineReason?: string;
  declineReasonDetail?: string;
};

/** Queue recipient for PMCM triage notifications (duplicate and high-fit inquiries). */
export const PMCM_INQUIRY_NOTIFICATION_RECIPIENT = 'pmcm-inquiry-desk';

type InquiryWithTriage = OpsInquiry & {
  normalizedEmail?: string;
  referralDetails?: string;
  loggedByRole?: string | null;
  loggedByName?: string | null;
  duplicateOfInquiryId?: string | null;
  previousDeclinedInquiryId?: string | null;
  previousDeclineReason?: string | null;
  privacyConsentAccepted?: boolean;
  privacyNoticeVersion?: string;
  marketingConsentAccepted?: boolean;
};

function addDays(value: Date, days: number) {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function sameNormalizedEmail(inquiry: InquiryWithTriage, normalizedEmail: string) {
  return (inquiry.normalizedEmail || normalizeEmail(inquiry.email)) === normalizedEmail;
}

function daysBetween(left: Date, right: Date) {
  return Math.abs(left.getTime() - right.getTime()) / 86_400_000;
}

/**
 * The client's acceptance email names the next step for how their account invitation went: a new
 * account gets pointed at the separate setup email, an existing one is told to sign in.
 */
export function inquiryAcceptedMessage(eventName: string, invitation: PrismAccountInvitationOutcome['outcome'] | null, language: ClientLanguage = 'en') {
  return inquiryAcceptedText(language, eventName, invitation);
}

/**
 * The client's decline email. Only the date and scope reasons are explained; internal reasons such as budget are never
 * disclosed. The first sentence becomes the mail subject, so it names the event.
 */
export function inquiryDeclinedMessage(eventName: string, declineReason?: string | null, language: ClientLanguage = 'en') {
  return inquiryDeclinedText(language, eventName, declineReason);
}

/** FR-55: unknown stored values fall back to English, the default language. */
function clientLanguageOf(inquiry: { preferredLanguage?: string | null }): ClientLanguage {
  return inquiry.preferredLanguage === 'fil' ? 'fil' : 'en';
}

/** FR-44: a client returning after this many days without an event counts as a dormant reactivation. */
const DORMANT_CLIENT_DAYS = 365;

function mapCompanyNameChange(row: { id: string; inquiryId: string; fromName: string; toName: string; reason: string; changedBy: string; changedAt: Date }): PrismCompanyNameChange {
  return { id: row.id, inquiryId: row.inquiryId, fromName: row.fromName, toName: row.toName, reason: row.reason, changedBy: row.changedBy, changedAt: row.changedAt.toISOString() };
}

/** An inquiry is for an event still ahead: its date may be today or later on the Philippine calendar. */
function upcomingEventDate(value: string): Date {
  const eventDate = new Date(value);
  if (Number.isNaN(eventDate.getTime())) throw new BadRequestException('Invalid event date');
  if (value.slice(0, 10) < prismCalendarDateKey()) throw new BadRequestException('Choose an event date from today onward');
  return eventDate;
}

/** How far a client portal is open; an event record only ever moves up this order. */
const PORTAL_ACCESS_RANK: Record<PrismClientPortalStatus, number> = { locked: 0, limited: 1, unlocked: 2 };

@Injectable()
export class InquiriesService {
  private readonly logger = new Logger(InquiriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notificationOutboxWriter: NotificationOutboxWriter,
    private readonly workflowCommandService: WorkflowCommandService,
    @Inject(ACCOUNT_PROVISIONING) private readonly accountProvisioning: AccountProvisioningPort,
    @Inject(PRISM_PORTAL_URLS) private readonly portals: PrismPortalUrls,
  ) {}

  async createInquiry(input: CreateInquiryInput) {
    if (input.source === 'Log on Behalf') {
      throw new BadRequestException('Public inquiries cannot use Log on Behalf source');
    }
    if (!input.privacyConsentAccepted) {
      throw new BadRequestException('Privacy consent is required before submitting a public inquiry');
    }

    // FR-50: the submitter gets a 24-hour edit link; only its hash is stored.
    const editToken = randomBytes(24).toString('base64url');
    const inquiry = await this.createInquiryRecord(input, undefined, editToken);
    return Object.assign(inquiry, { editToken, editableUntil: new Date(inquiry.createdAt.getTime() + INQUIRY_EDIT_WINDOW_HOURS * 3_600_000).toISOString() });
  }

  /** FR-50: the submitter's view of the inquiry while it can still be edited. */
  async getPublicEdit(token: string): Promise<PrismPublicInquiryEdit> {
    const inquiry = await this.requireEditableInquiry(token);
    return this.mapPublicEdit(inquiry);
  }

  /** FR-50: changes within 24 hours of submission, until PMCM reviews the inquiry. */
  async updatePublicEdit(token: string, input: EditPublicInquiryInput): Promise<PrismPublicInquiryEdit> {
    const inquiry = await this.requireEditableInquiry(token);
    const data: Prisma.OpsInquiryUpdateInput = {
      ...(input.eventName !== undefined ? { eventName: input.eventName } : {}),
      ...(input.eventType !== undefined ? { eventType: input.eventType } : {}),
      ...(input.eventDate !== undefined ? { eventDate: upcomingEventDate(input.eventDate) } : {}),
      ...(input.message !== undefined ? { message: input.message } : {}),
      ...(input.seatingArrangement !== undefined ? { seatingArrangement: input.seatingArrangement } : {}),
      ...(input.stagePosition !== undefined ? { stagePosition: input.stagePosition } : {}),
      ...(input.setupNotes !== undefined ? { setupNotes: input.setupNotes || null } : {}),
    };
    const updated = await this.prisma.opsInquiry.update({ where: { id: inquiry.id }, data });
    await this.audit(undefined, 'Inquiry submitter', 'Submitter edited the inquiry within the edit window', {
      actorRole: OpsUserRole.System, actionType: AuditActionType.Update, category: AuditCategory.Events,
      affectedType: 'inquiry', affectedId: inquiry.id, affectedLabel: updated.eventName, metadata: { fields: Object.keys(data) },
    });
    return this.mapPublicEdit(updated);
  }

  private async requireEditableInquiry(token: string) {
    const editTokenHash = createHash('sha256').update(token).digest('hex');
    const inquiry = await this.prisma.opsInquiry.findUnique({ where: { editTokenHash } });
    if (!inquiry) throw new NotFoundException('This edit link is not valid');
    if (inquiry.status !== 'new') throw new BadRequestException('PMCM has reviewed this inquiry, so it can no longer be edited here. Reply to PMCM by email with any changes.');
    if (Date.now() > inquiry.createdAt.getTime() + INQUIRY_EDIT_WINDOW_HOURS * 3_600_000) throw new BadRequestException('The 24-hour edit window has closed. Reply to PMCM by email with any changes.');
    return inquiry;
  }

  private mapPublicEdit(inquiry: OpsInquiry): PrismPublicInquiryEdit {
    return {
      eventName: inquiry.eventName, eventType: inquiry.eventType, eventDate: inquiry.eventDate.toISOString().slice(0, 10), message: inquiry.message,
      seatingArrangement: inquiry.seatingArrangement, stagePosition: inquiry.stagePosition, setupNotes: inquiry.setupNotes,
      editableUntil: new Date(inquiry.createdAt.getTime() + INQUIRY_EDIT_WINDOW_HOURS * 3_600_000).toISOString(),
    };
  }

  async logInquiryOnBehalf(input: CreateInquiryInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = this.requireVerifiedActor(actor);
    if (verifiedActor.role !== OpsUserRole.PmcmAdmin && verifiedActor.role !== OpsUserRole.System) {
      throw new ForbiddenException('Only PMCM can log inquiries on behalf of clients');
    }

    return this.createInquiryRecord(input, verifiedActor);
  }

  async updateInquiryStatus(inquiryId: string, input: UpdateInquiryStatusInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = this.requireVerifiedActor(actor);
    let current: OpsInquiry | null = null;
    let data: Prisma.OpsInquiryUpdateInput = {};
    // True only for the call that moves the inquiry into accepted, so a repeat accept announces and invites nothing new.
    let movedToAccepted = false;
    // Same guard for decline: a repeat decline of an already-declined inquiry does not email the client again.
    let movedToDeclined = false;

    return this.workflowCommandService.execute<OpsInquiry>({
      name: 'update_inquiry_status',
      validateState: async () => {
        const found = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId }, include: { mergedInto: true } });
        if (!found) throw new NotFoundException('Inquiry not found');
        current = found;
        if (found.mergedInto) {
          throw new ConflictException('Merged inquiries are resolved through their primary inquiry');
        }
        if (current.status === 'declined' && input.status !== 'declined') {
          throw new BadRequestException('Declined inquiries are permanently flagged and cannot be reopened');
        }
        if (input.status === 'accepted' && current.status !== 'accepted') await this.assertNotRepeatOfOpenInquiry(current);
        const now = new Date();
        data =
          input.status === 'accepted'
            ? {
                status: 'accepted',
                acceptedAt: current.acceptedAt ?? now,
                declineReason: null,
              }
            : input.status === 'pending'
              ? {
                  status: 'pending',
                  pendingAt: now,
                }
              : input.status === 'declined'
                ? {
                    status: 'declined',
                    declinedAt: current.declinedAt ?? now,
                    declineReason: storedInquiryDeclineReason(input),
                  }
                : {
                    status: input.status,
                  };
      },
      write: () => this.prisma.$transaction(async (tx) => {
        // QUERY_AUDIT_RAW_SQL: lock the inquiry so concurrent status changes serialize before the transition is checked.
        await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.inquiries WHERE id = ${inquiryId} FOR UPDATE`;
        const locked = await tx.opsInquiry.findUnique({ where: { id: inquiryId } });
        if (!locked) throw new NotFoundException('Inquiry not found');
        if (input.status === 'accepted' && locked.status === 'accepted') return locked;
        if (locked.status === 'declined' && input.status !== 'declined') {
          throw new BadRequestException('Declined inquiries are permanently flagged and cannot be reopened');
        }
        // A signed conforme made the inquiry a live event; stopping it is an event decision, not an inquiry status.
        if (locked.conformeSignedAt) {
          throw new BadRequestException('This inquiry has a signed conforme. Cancel or postpone the event instead of changing the inquiry status');
        }
        movedToAccepted = input.status === 'accepted';
        movedToDeclined = input.status === 'declined' && locked.status !== 'declined';
        const updated = await tx.opsInquiry.update({ where: { id: inquiryId }, data });
        // UAT 4.1: acceptance opens briefing & proposal. The client answers the briefing and reviews the proposal in a
        // limited portal; the conforme follows the approved proposal and opens the rest.
        if (movedToAccepted) await this.ensureConformeEvent(tx, updated, 'limited');
        if (tx.opsInquiryStatusHistory?.create) {
          await tx.opsInquiryStatusHistory.create({
            data: {
              id: `inq_status_${randomUUID()}`,
              inquiryId,
              eventId: (await tx.opsEvent.findFirst({ where: { inquiryId }, select: { id: true } }))?.id ?? null,
              fromStatus: current?.status ?? null,
              toStatus: input.status,
              transition: `inquiry:${current?.status ?? 'unknown'}->${input.status}`,
              actorId: verifiedActor.id,
              actorRole: verifiedActor.role,
              actorName: verifiedActor.name,
            },
          });
        }
        return updated;
      }),
      sideEffects: async (inquiry) => {
        if (input.status === 'accepted' && movedToAccepted) {
          await Promise.all([
          this.audit(undefined, verifiedActor.name, `Accepted inquiry for ${inquiry.clientName}; briefing and proposal opened`, {
            actorRole: verifiedActor.role,
            actorEmail: verifiedActor.email,
            metadata: { actorId: verifiedActor.id },
          }),
            this.notify(undefined, inquiry.email, 'PMCM accepted your inquiry; your event briefing is open', 'viber'),
          ]);
          // The client needs the account to answer the briefing and review the proposal, so the invitation goes out with the acceptance.
          const invitation = await this.sendClientPortalInvitationAfterCommit(inquiry.id, this.invitationActorFor(verifiedActor));
          // Sent after the invitation so it can point the client at the right next step for that outcome.
          await this.notify(undefined, inquiry.email, inquiryAcceptedMessage(inquiry.eventName, invitation, clientLanguageOf(inquiry)));
        }
        if (input.status === 'pending') {
          await this.audit(undefined, verifiedActor.name, `Marked inquiry pending for ${inquiry.clientName}`, {
            actorRole: verifiedActor.role,
            actorEmail: verifiedActor.email,
            metadata: { actorId: verifiedActor.id },
          });
        }
        if (input.status === 'declined') {
          const storedReason = storedInquiryDeclineReason(input);
          const reasonSuffix = storedReason ? `: ${storedReason}` : ' with no reason given';
          await this.audit(undefined, verifiedActor.name, `Declined inquiry for ${inquiry.clientName}${reasonSuffix}`, {
            actorRole: verifiedActor.role,
            actorEmail: verifiedActor.email,
            metadata: { actorId: verifiedActor.id },
          });
          if (movedToDeclined) await this.notifyClientDeclined(inquiry, input.declineReason);
        }
      },
    });
  }

  async sendConformeReminder(inquiryId: string, actor: ResolvedEventOpsActor) {
    return this.sendConformeReminderForInquiry(inquiryId, this.requireVerifiedActor(actor));
  }

  async runConformeReminderSweep() {
    const inquiries = await this.prisma.opsInquiry.findMany({
      where: {
        status: 'accepted',
        conformeSentAt: { not: null },
        conformeSignedAt: null,
      },
    });

    const now = new Date();
    for (const inquiry of inquiries) { // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: reminder sweep processes only accepted unsigned inquiries.
      const reminderBase = inquiry.lastConformeReminderAt ?? inquiry.conformeSentAt;
      if (!reminderBase) continue;

      const dueAt = addDays(reminderBase, inquiry.followUpIntervalDays);
      if (dueAt <= now) {
        try {
          await this.sendConformeReminderForInquiry(inquiry.id, 'System');
        } catch (error) {
          if (!(error instanceof ConflictException)) throw error;
        }
      }
    }
  }

  async markPortalInvitationOpenedByEmail(email: string) {
    const normalizedEmail = normalizeEmail(email);
    const now = new Date();
    await this.prisma.opsInquiry.updateMany({
      where: {
        normalizedEmail,
        portalInvitationStatus: 'sent',
        portalInvitationOpenedAt: null,
      },
      data: {
        portalInvitationStatus: 'opened',
        portalInvitationOpenedAt: now,
      },
    });
  }

  /** PMCM re-sends the client's portal invitation for an accepted inquiry, whether or not the conforme is signed yet. */
  async resendClientPortalInvitation(inquiryId: string, actor: ResolvedEventOpsActor) {
    const verified = this.requireVerifiedActor(actor);
    return this.issueClientPortalInvitation(inquiryId, this.invitationActorFor(verified));
  }

  /**
   * Called after PMCM's acceptance commits. Failures are recorded on the inquiry and in the audit trail
   * instead of reaching the signer, because the signature itself has already been stored.
   */
  async sendClientPortalInvitationAfterCommit(inquiryId: string, actor: AccountInvitationActor): Promise<PrismAccountInvitationOutcome['outcome'] | null> {
    try {
      const { outcome } = await this.issueClientPortalInvitation(inquiryId, actor);
      return outcome.outcome;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Client portal invitation was not issued for inquiry ${inquiryId}: ${reason}`);
      await this.prisma.opsInquiry.update({
        where: { id: inquiryId },
        data: { portalInvitationStatus: PortalInvitationStatus.NotSent, portalInvitationSentAt: null, portalInvitationOpenedAt: null, portalInvitationExpiresAt: null },
      });
      await this.audit(undefined, actor.name, 'Client portal invitation could not be issued after the inquiry was accepted', {
        actorRole: actor.role,
        actionType: AuditActionType.General,
        category: AuditCategory.Access,
        affectedType: 'inquiry',
        affectedId: inquiryId,
        severity: 'warning',
      });
      return null;
    }
  }

  private async issueClientPortalInvitation(inquiryId: string, actor: AccountInvitationActor) {
    const inquiry = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId } });
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    if (inquiry.status !== 'accepted') {
      throw new ConflictException('Client portal invitations are sent once PMCM has accepted the inquiry');
    }
    const outcome = await this.accountProvisioning.provision({
      email: inquiry.email,
      name: inquiry.clientName,
      role: 'client',
      organization: inquiry.companyName,
      source: 'inquiry_acceptance',
      sourceId: inquiry.id,
      actor,
    });
    const updated = await this.recordPortalInvitationOutcome(inquiryId, outcome);
    return { outcome, inquiry: updated };
  }

  /** `invited` is sent, `existing_account` means the client already signs in, and any refusal leaves the invitation not sent. */
  private recordPortalInvitationOutcome(inquiryId: string, outcome: PrismAccountInvitationOutcome) {
    const data = outcome.outcome === 'invited'
      ? { portalInvitationStatus: PortalInvitationStatus.Sent, portalInvitationSentAt: new Date(outcome.sentAt), portalInvitationOpenedAt: null, portalInvitationExpiresAt: new Date(outcome.expiresAt) }
      : outcome.outcome === 'existing_account'
        ? { portalInvitationStatus: PortalInvitationStatus.Opened, portalInvitationOpenedAt: new Date() }
        : { portalInvitationStatus: PortalInvitationStatus.NotSent, portalInvitationSentAt: null, portalInvitationOpenedAt: null, portalInvitationExpiresAt: null };
    return this.prisma.opsInquiry.update({ where: { id: inquiryId }, data });
  }

  async uploadConforme(
    inquiryId: string,
    input: { type?: string; fileName: string; mimeType?: string; sizeBytes?: number; storageObjectId?: string },
    actor: ResolvedEventOpsActor,
  ): Promise<OpsDocument> {
    let inquiry: OpsInquiry | null = null;
    const now = new Date();

    return this.workflowCommandService.execute<
      { document: OpsDocument; event: OpsEvent },
      OpsDocument
    >({
      name: 'upload_conforme',
      validateState: async () => {
        if (input.type && input.type !== 'signed_conforme') {
          throw new BadRequestException('Conforme upload must be a signed conforme document');
        }
        inquiry = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId } });
        if (!inquiry) throw new NotFoundException('Inquiry not found');
        if (inquiry.status !== 'accepted' || inquiry.conformeSignedAt) {
          throw new BadRequestException('Inquiry must be accepted before conforme upload');
        }
      },
      write: async () => {
        if (!inquiry) throw new NotFoundException('Inquiry not found');

        return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          // Transaction scope: DB reads/writes only. No external IO inside this callback.
          // QUERY_AUDIT_RAW_SQL: serialize legacy scanned-conforme confirmation with digital signatures and template revisions.
          await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.inquiries WHERE id = ${inquiry!.id} FOR UPDATE`;
          const lockedInquiry = await tx.opsInquiry.findUnique({ where: { id: inquiry!.id } });
          if (!lockedInquiry || lockedInquiry.status !== 'accepted' || lockedInquiry.conformeSignedAt) {
            throw new ConflictException('Inquiry state changed; refresh before confirming the conforme');
          }
          await this.requireConformeReady(tx, lockedInquiry.id);
          const event = await this.ensureConformeEvent(tx, lockedInquiry, input.storageObjectId ? 'unlocked' : 'limited');
          if (input.storageObjectId) await this.confirmStoredConforme(tx, lockedInquiry.id, event.id, input.storageObjectId, now);

          const document = await tx.opsDocument.create({
            data: {
              id: `doc_${randomUUID()}`,
              eventId: event.id,
              type: input.type ?? 'signed_conforme',
              fileName: input.fileName,
              status: input.storageObjectId ? 'approved' : 'pending',
              mimeType: input.mimeType ?? null,
              sizeBytes: input.sizeBytes ?? null,
              uploadedByRole: 'client',
            },
          });

          return { document, event };
        });
      },
      sideEffects: async ({ document, event }) => {
        const sideEffects: Array<Promise<unknown>> = [
          this.audit(event.id, actor.name, input.storageObjectId ? 'Confirmed stored signed conforme and unlocked client portal' : 'Recorded conforme metadata pending W10 storage confirmation', {
            actorRole: actor.role,
            actorEmail: actor.email,
            category: AuditCategory.Documents,
            actionType: AuditActionType.Upload,
            affectedType: 'document',
            affectedId: document.id,
            affectedLabel: document.fileName,
          }),
          ...(input.storageObjectId ? [this.notify(event.id, event.clientName, 'Client portal unlocked')] : []),
        ];

        await Promise.all(sideEffects);
      },
      project: ({ document }) => document,
    });
  }

  /** A scanned, stored signed conforme activates the event and supersedes any in-app version still awaiting signatures. */
  private async confirmStoredConforme(tx: Prisma.TransactionClient, inquiryId: string, eventId: string, storageObjectId: string, signedAt: Date) {
    const stored = await tx.opsStoredObject.findUnique({ where: { id: storageObjectId } });
    if (!stored || stored.eventId !== eventId || stored.usage !== 'signed_conforme' || stored.lifecycleState !== 'stored') {
      throw new BadRequestException('Conforme requires a confirmed stored W10 signed-conforme object');
    }
    await this.activateAfterConforme(tx, inquiryId, signedAt);
    // The scanned conforme is the signed record now; an in-app version still awaiting signatures would
    // otherwise stay open on the client's conforme page and refuse every acknowledgment.
    await tx.opsConformeExecution.updateMany({
      where: { inquiryId, status: { in: ['awaiting_client', 'awaiting_pmcm'] } },
      data: { status: 'superseded' },
    });
  }

  /**
   * UAT 5.2: the conforme follows the proposal. It can be prepared, signed or uploaded only once the client has
   * approved the proposal on the event workspace that inquiry acceptance opened. Returns the latest briefing so the
   * conforme can be filled in from it (UAT 5.1).
   */
  async requireConformeReady(tx: Prisma.TransactionClient, inquiryId: string) {
    const event = await tx.opsEvent.findFirst({ where: { inquiryId }, select: { id: true, proposalClientStatus: true } });
    if (event?.proposalClientStatus !== 'approved') {
      throw new ConflictException('The conforme comes after the proposal. The client must approve the proposal before the conforme can be prepared, signed or uploaded');
    }
    const briefing = await tx.opsBriefing.findFirst({
      where: { eventId: event.id },
      orderBy: { submittedAt: 'desc' },
      select: { venue: true, guestCount: true, confirmedDate: true, confirmedStartTime: true, confirmedEndTime: true, moodAndStyling: true },
    });
    return { eventId: event.id, briefing };
  }

  /** Shared transaction seam for verified client+PMCM in-app conforme completion. */
  async activateAfterConforme(tx: Prisma.TransactionClient, inquiryId: string, signedAt: Date) {
    const inquiry = await tx.opsInquiry.findUnique({ where: { id: inquiryId } });
    if (!inquiry || inquiry.status !== 'accepted') throw new ConflictException('Only accepted inquiries can activate an event');
    const event = await this.ensureConformeEvent(tx, inquiry, 'unlocked');
    await tx.opsInquiry.update({ where: { id: inquiryId }, data: { conformeSignedAt: signedAt, portalActivatedAt: signedAt } });
    return { event, inquiry };
  }

  /**
   * FR-54: the locked event record that holds pre-conforme documents (NDA, other required files) before the conforme.
   * It is the same record the conforme later unlocks; the client portal stays locked until then.
   */
  async ensurePreConformeWorkspace(inquiryId: string, actor: ResolvedEventOpsActor): Promise<{ eventId: string }> {
    const verifiedActor = this.requireVerifiedActor(actor);
    if (verifiedActor.role !== OpsUserRole.PmcmAdmin) throw new ForbiddenException('Only PMCM can attach pre-conforme documents');
    return this.prisma.$transaction(async (tx) => {
      const inquiry = await tx.opsInquiry.findUnique({ where: { id: inquiryId } });
      if (!inquiry) throw new NotFoundException('Inquiry not found');
      if (inquiry.status === 'declined' || inquiry.conformeSignedAt) throw new BadRequestException('Pre-conforme documents are for open inquiries before the conforme is signed');
      const event = await this.ensureConformeEvent(tx, inquiry, inquiry.status === 'accepted' ? 'limited' : 'locked');
      return { eventId: event.id };
    });
  }

  /** FR-54: the existing pre-conforme record, if any; reading never creates one. */
  async findPreConformeWorkspace(inquiryId: string, actor: ResolvedEventOpsActor): Promise<{ eventId: string | null }> {
    const verifiedActor = this.requireVerifiedActor(actor);
    if (verifiedActor.role !== OpsUserRole.PmcmAdmin) throw new ForbiddenException('Only PMCM can read pre-conforme documents');
    const event = await this.prisma.opsEvent.findFirst({ where: { inquiryId }, select: { id: true } });
    return { eventId: event?.id ?? null };
  }

  /**
   * The event record behind an inquiry, created on first need and only ever opened further: `locked` before
   * acceptance, `limited` (briefing and proposal) once PMCM accepts, `unlocked` once the conforme is signed.
   */
  private async ensureConformeEvent(tx: Prisma.TransactionClient, inquiry: OpsInquiry, access: PrismClientPortalStatus) {
    let event = await tx.opsEvent.findFirst({ where: { inquiryId: inquiry.id } });
    if (event?.archived) throw new ConflictException('Archived event workspaces cannot be activated');
    const open = access !== 'locked';
    if (!event) {
      event = await tx.opsEvent.create({
        data: {
          id: `evt_${randomUUID()}`,
          inquiryId: inquiry.id,
          clientName: inquiry.clientName,
          eventName: inquiry.eventName,
          eventDate: inquiry.eventDate,
          eventType: inquiry.eventType,
          status: open ? 'briefing' : 'inquiry',
          clientPortalStatus: access,
          ...(access === 'unlocked' ? { billingRequestedAt: new Date() } : {}),
          readiness: open ? 'Client briefing open' : 'Awaiting inquiry acceptance',
        },
      });
      await tx.opsPostEventDocument.createMany({
        data: [
          { id: `ped_${randomUUID()}`, eventId: event.id, title: 'Completion report', status: 'pending' },
          { id: `ped_${randomUUID()}`, eventId: event.id, title: 'Photo and video turnover', status: 'pending' },
        ],
      });
    } else if (PORTAL_ACCESS_RANK[access] > (PORTAL_ACCESS_RANK[event.clientPortalStatus as PrismClientPortalStatus] ?? 0)) {
      event = await tx.opsEvent.update({
        where: { id: event.id },
        data: {
          clientPortalStatus: access,
          // UAT 5.3: the signed conforme asks commercial to issue the billing statement from the approved proposal.
          ...(access === 'unlocked' && !event.billingRequestedAt ? { billingRequestedAt: new Date() } : {}),
          ...(event.status === 'inquiry' ? { status: 'briefing', readiness: 'Client briefing open' } : {}),
        },
      });
    }
    return event;
  }

  private async createInquiryRecord(input: CreateInquiryInput, actor?: ResolvedEventOpsActor & { id: string; verified: true }, editToken?: string) {
    const normalizedEmail = normalizeEmail(input.email);
    const eventDate = upcomingEventDate(input.eventDate);

    const source = input.source ?? '';
    if (source === 'Log on Behalf' && !actor) {
      throw new BadRequestException('Public inquiries cannot use Log on Behalf source');
    }

    // Organization and high-fit are derived server-side only; public payloads cannot supply them.
    const organizationKey = inquiryOrganizationKey(input.companyName);
    const highFit = isDeterministicHighFitInquiry(
      { clientType: input.clientType ?? '', companyName: input.companyName, eventDate },
      new Date(),
    );
    let duplicate: InquiryWithTriage | undefined;
    let previousDeclined: InquiryWithTriage | undefined;

    return this.workflowCommandService.execute<OpsInquiry>({
      name: actor ? 'log_inquiry_on_behalf' : 'create_inquiry',
      validateState: async () => {
        const existingInquiries = (await this.prisma.opsInquiry.findMany({
          where: { normalizedEmail },
          take: 100,
          orderBy: { createdAt: 'asc' },
        })) as InquiryWithTriage[];
        const sameEmail = existingInquiries.filter((inquiry) => sameNormalizedEmail(inquiry, normalizedEmail));
        duplicate = sameEmail
          .filter((inquiry) => inquiry.status !== 'declined' && daysBetween(inquiry.eventDate, eventDate) <= 14)
          .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())[0];
        previousDeclined = sameEmail
          .filter((inquiry) => inquiry.status === 'declined')
          .sort((left, right) => {
            const leftDate = left.declinedAt ?? left.createdAt;
            const rightDate = right.declinedAt ?? right.createdAt;
            return rightDate.getTime() - leftDate.getTime();
          })[0];
      },
      write: () =>
        this.prisma.opsInquiry.create({
          data: {
            id: `inq_${randomUUID()}`,
            clientName: input.clientName,
            companyName: input.companyName ?? '',
            email: input.email.trim(),
            normalizedEmail,
            organizationKey,
            eventName: input.eventName,
            eventType: input.eventType ?? input.clientType,
            eventDate,
            clientType: input.clientType ?? '',
            source,
            channel: input.channel ?? null,
            referralDetails: input.referralDetails ?? '',
            loggedByRole: actor?.role ?? null,
            loggedByName: actor?.name ?? null,
            duplicateOfInquiryId: duplicate?.id ?? null,
            previousDeclinedInquiryId: previousDeclined?.id ?? null,
            previousDeclineReason: previousDeclined?.declineReason ?? null,
            message: input.message ?? '',
            seatingArrangement: input.seatingArrangement ?? null,
            stagePosition: input.stagePosition ?? null,
            setupNotes: input.setupNotes || null,
            privacyConsentAccepted: input.privacyConsentAccepted === true,
            privacyNoticeVersion: input.privacyNoticeVersion ?? '',
            marketingConsentAccepted: Boolean(input.marketingConsentAccepted),
            editTokenHash: editToken ? createHash('sha256').update(editToken).digest('hex') : null,
            status: 'new',
          },
        }),
      sideEffects: async (inquiry) => {
        const auditActor = actor ?? { name: 'System', role: OpsUserRole.System };
        await Promise.all([
          this.audit(undefined, auditActor.name, duplicate ? 'Created duplicate inquiry' : 'Created new inquiry', {
            actorRole: auditActor.role,
            actorEmail: actor?.email,
            actionType: AuditActionType.Create,
            category: AuditCategory.Events,
            affectedType: 'inquiry',
            affectedId: inquiry.id,
            affectedLabel: inquiry.eventName,
            metadata: {
              duplicateOfInquiryId: duplicate?.id ?? null,
              previousDeclinedInquiryId: previousDeclined?.id ?? null,
              source,
              actorId: actor?.id ?? null,
            },
          }),
          this.notify(undefined, inquiry.email, inquiryReceivedText(clientLanguageOf(inquiry), inquiry.eventName, editToken ? { hours: INQUIRY_EDIT_WINDOW_HOURS, link: `${this.portals.client}/inquiry/edit?token=${editToken}` } : undefined)),
          ...(duplicate
            ? [this.notifyPmcmTriage(inquiry.id, 'duplicate', `Possible duplicate inquiry from ${inquiry.clientName} for ${inquiry.eventName}; matches ${duplicate.id}`)]
            : []),
          ...(highFit
            ? [this.notifyPmcmTriage(inquiry.id, 'high-fit', `High-fit inquiry from ${inquiry.clientName} (${inquiry.companyName}) for ${inquiry.eventName}`)]
            : []),
          this.notifyDormantReactivation(inquiry),
        ]);
      },
    });
  }

  /**
   * UAT 3.6: event dates are first come, first served. A repeat inquiry (same client, a date within 14 days of an open
   * one) stays logged, but it never becomes a second event while the first still holds the date. PMCM reviews the
   * change with the client in a meeting from the first event's details, or merges the repeat into it.
   */
  private async assertNotRepeatOfOpenInquiry(inquiry: OpsInquiry) {
    if (!inquiry.duplicateOfInquiryId) return;
    const original = await this.prisma.opsInquiry.findUnique({
      where: { id: inquiry.duplicateOfInquiryId },
      select: { id: true, eventName: true, status: true, mergedIntoInquiryId: true },
    });
    if (!original || original.status === 'declined' || original.mergedIntoInquiryId === inquiry.id) return;
    throw new ConflictException(
      `This inquiry repeats ${original.eventName} (${original.id}), which holds the date first. Dates are first come, first served, so it cannot become a second event: review the change with the client in a meeting from that event's details, or merge this inquiry into it.`,
    );
  }

  /** FR-44: PMCM edits the company name; the organization key follows and the change is logged with its reason. */
  async updateCompanyName(inquiryId: string, input: UpdateInquiryCompanyNameInput, actor: ResolvedEventOpsActor): Promise<PrismCompanyNameChange> {
    const verifiedActor = this.requireVerifiedActor(actor);
    if (verifiedActor.role !== OpsUserRole.PmcmAdmin && verifiedActor.role !== OpsUserRole.System) {
      throw new ForbiddenException('Only PMCM can change a company name');
    }
    return this.prisma.$transaction(async (tx) => {
      const inquiry = await tx.opsInquiry.findUnique({ where: { id: inquiryId }, select: { id: true, companyName: true } });
      if (!inquiry) throw new NotFoundException('Inquiry not found');
      const fromName = inquiry.companyName ?? '';
      if (fromName.trim() === input.companyName) throw new BadRequestException('The company name is unchanged');
      await tx.opsInquiry.update({ where: { id: inquiryId }, data: { companyName: input.companyName, organizationKey: inquiryOrganizationKey(input.companyName) } });
      const change = await tx.opsInquiryCompanyNameChange.create({ data: {
        id: `icn_${randomUUID()}`, inquiryId, fromName, toName: input.companyName, reason: input.reason, changedBy: verifiedActor.name,
      } });
      await writeAudit(this.auditWriter, undefined, verifiedActor.name, `Changed company name from "${fromName}" to "${input.companyName}"`, {
        actorRole: verifiedActor.role,
        actorEmail: verifiedActor.email,
        actionType: AuditActionType.Update,
        category: AuditCategory.Events,
        affectedType: 'inquiry',
        affectedId: inquiryId,
        affectedLabel: input.companyName,
        metadata: { fromName, toName: input.companyName, reason: input.reason, actorId: verifiedActor.id ?? null },
      }, { prisma: tx, correlationId: `inquiry-company-name:${change.id}`, actorId: verifiedActor.id });
      return mapCompanyNameChange(change);
    });
  }

  /** FR-02: PMCM moves an inquiry onto the bidding path (with bid status and due date) or back to the standard path. */
  async setIntakePath(inquiryId: string, input: SetInquiryIntakePathInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = this.requireVerifiedActor(actor);
    if (verifiedActor.role !== OpsUserRole.PmcmAdmin && verifiedActor.role !== OpsUserRole.System) {
      throw new ForbiddenException('Only PMCM can change the inquiry path');
    }
    const bidding = input.intakePath === 'bidding';
    const saved = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.opsInquiry.findUnique({ where: { id: inquiryId }, select: { id: true } });
      if (!existing) throw new NotFoundException('Inquiry not found');
      const inquiry = await tx.opsInquiry.update({ where: { id: inquiryId }, data: {
        intakePath: input.intakePath,
        bidStatus: bidding ? input.bidStatus : null,
        bidDueAt: bidding && input.bidDueAt ? new Date(input.bidDueAt) : null,
      } });
      await writeAudit(this.auditWriter, undefined, verifiedActor.name, bidding ? `Bidding path: bid ${input.bidStatus}` : 'Moved inquiry to the standard path', {
        actorRole: verifiedActor.role,
        actorEmail: verifiedActor.email,
        actionType: AuditActionType.Update,
        category: AuditCategory.Events,
        affectedType: 'inquiry',
        affectedId: inquiryId,
        affectedLabel: inquiry.eventName,
        metadata: { intakePath: input.intakePath, bidStatus: input.bidStatus ?? null, bidDueAt: input.bidDueAt ?? null, actorId: verifiedActor.id ?? null },
      }, { prisma: tx, correlationId: `inquiry-intake-path:${inquiryId}:${Date.now()}`, actorId: verifiedActor.id });
      return inquiry;
    });
    // FR-43: winning the bid converts it: the inquiry is accepted, so the conforme and portal invitation go out, and the
    // bid workspace (TOR, quotes, cost estimate) becomes the event once the client signs.
    if (bidding && input.bidStatus === 'won' && saved.status !== 'accepted' && saved.status !== 'declined') {
      return mapInquirySummary(await this.updateInquiryStatus(inquiryId, { status: 'accepted' }, actor));
    }
    return mapInquirySummary(saved);
  }

  /** FR-55: PMCM sets the language of this client's automated messages. */
  async setClientLanguage(inquiryId: string, input: SetClientLanguageInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = this.requireVerifiedActor(actor);
    if (verifiedActor.role !== OpsUserRole.PmcmAdmin && verifiedActor.role !== OpsUserRole.System) throw new ForbiddenException('Only PMCM can change the client language');
    const existing = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId }, select: { id: true } });
    if (!existing) throw new NotFoundException('Inquiry not found');
    const inquiry = await this.prisma.opsInquiry.update({ where: { id: inquiryId }, data: { preferredLanguage: input.language } });
    await this.audit(undefined, verifiedActor.name, `Set client message language to ${input.language}`, {
      actorRole: verifiedActor.role, actorEmail: verifiedActor.email, actionType: AuditActionType.Update, category: AuditCategory.Events,
      affectedType: 'inquiry', affectedId: inquiryId, affectedLabel: inquiry.eventName, metadata: { language: input.language, actorId: verifiedActor.id ?? null },
    });
    return mapInquirySummary(inquiry);
  }

  async listCompanyNameChanges(inquiryId: string): Promise<PrismCompanyNameChange[]> {
    // QUERY_AUDIT_ALLOW_UNBOUNDED: one inquiry's company name history.
    const rows = await this.prisma.opsInquiryCompanyNameChange.findMany({ where: { inquiryId }, orderBy: [{ changedAt: 'desc' }, { id: 'desc' }] });
    return rows.map(mapCompanyNameChange);
  }

  /**
   * FR-44: a returning client whose last event was over a year ago is a reactivation; PMCM gets the history.
   * Matches the same contact email or organization, ignoring the new inquiry itself.
   */
  private async notifyDormantReactivation(inquiry: { id: string; clientName: string; normalizedEmail: string | null; organizationKey: string | null }) {
    const matchers = [
      ...(inquiry.normalizedEmail ? [{ normalizedEmail: inquiry.normalizedEmail }] : []),
      ...(inquiry.organizationKey ? [{ organizationKey: inquiry.organizationKey }] : []),
    ];
    if (matchers.length === 0) return;
    // QUERY_AUDIT_ALLOW_UNBOUNDED: one client's past events, newest first and capped.
    const pastEvents = await this.prisma.opsEvent.findMany({
      where: { inquiry: { id: { not: inquiry.id }, OR: matchers } },
      orderBy: [{ eventDate: 'desc' }, { id: 'desc' }],
      take: 20,
      select: { eventName: true, eventDate: true },
    });
    const latest = pastEvents[0];
    if (!latest || Date.now() - latest.eventDate.getTime() < DORMANT_CLIENT_DAYS * 86_400_000) return;
    const summary = `Returning client ${inquiry.clientName}: ${pastEvents.length} past event${pastEvents.length === 1 ? '' : 's'}, last "${latest.eventName}" on ${latest.eventDate.toISOString().slice(0, 10)}.`;
    await writeNotification(this.notificationOutboxWriter, undefined, PMCM_INQUIRY_NOTIFICATION_RECIPIENT, summary, 'email', { idempotencyKey: `inquiry-reactivation:${inquiry.id}` });
  }

  /** PMCM-only organization merge. The source inquiry is folded into the primary and the merge is recorded with audit. */
  async mergeInquiry(primaryInquiryId: string, input: MergeInquiryInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = this.requireVerifiedActor(actor);
    if (verifiedActor.role !== OpsUserRole.PmcmAdmin && verifiedActor.role !== OpsUserRole.System) {
      throw new ForbiddenException('Only PMCM can merge inquiries');
    }
    if (input.sourceInquiryId === primaryInquiryId) {
      throw new BadRequestException('An inquiry cannot be merged into itself');
    }

    let matchBasis: InquiryMatchBasis | null = null;
    let sourceName = '';
    return this.workflowCommandService.execute<OpsInquiryMerge>({
      name: 'merge_inquiry',
      validateState: async () => {
        const [source, primary] = await Promise.all([
          this.prisma.opsInquiry.findUnique({ where: { id: input.sourceInquiryId }, include: { mergedInto: true } }),
          this.prisma.opsInquiry.findUnique({ where: { id: primaryInquiryId }, include: { mergedInto: true } }),
        ]);
        if (!source || !primary) throw new NotFoundException('Inquiry not found');
        if (source.mergedInto || primary.mergedInto) {
          throw new ConflictException('Merged inquiries cannot be merged again');
        }
        if (source.status === 'accepted') {
          throw new ConflictException('Accepted inquiries cannot be merged; resolve the conforme on the primary inquiry');
        }
        matchBasis = resolveInquiryMergeBasis(
          { organizationKey: source.organizationKey, normalizedEmail: source.normalizedEmail },
          { organizationKey: primary.organizationKey, normalizedEmail: primary.normalizedEmail },
        );
        if (!matchBasis) {
          throw new BadRequestException('Inquiries can only be merged when they share an organization or contact email');
        }
        sourceName = source.clientName;
      },
      write: () => this.prisma.$transaction(async (tx) => {
        const [lowId, highId] = [input.sourceInquiryId, primaryInquiryId].sort();
        // QUERY_AUDIT_RAW_SQL: row locks in id order so concurrent merges serialize; the unique merged_inquiry_id guards double merges.
        await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM event_lifecycle.inquiries WHERE id IN (${lowId}, ${highId}) ORDER BY id FOR UPDATE`;
        const [source, primary] = await Promise.all([
          tx.opsInquiry.findUnique({ where: { id: input.sourceInquiryId }, include: { mergedInto: true } }),
          tx.opsInquiry.findUnique({ where: { id: primaryInquiryId }, include: { mergedInto: true } }),
        ]);
        if (!source || !primary) throw new NotFoundException('Inquiry not found');
        if (source.mergedInto || primary.mergedInto || source.status === 'accepted') {
          throw new ConflictException('Inquiry state changed; refresh before merging');
        }
        try {
          return await tx.opsInquiryMerge.create({
            data: {
              id: `inq_merge_${randomUUID()}`,
              primaryInquiryId,
              mergedInquiryId: input.sourceInquiryId,
              organizationKey: primary.organizationKey,
              matchBasis: matchBasis!,
              reason: input.reason,
              actorId: verifiedActor.id,
              actorRole: verifiedActor.role,
              actorName: verifiedActor.name,
            },
          });
        } catch (error) {
          if ((error as { code?: string }).code === 'P2002') {
            throw new ConflictException('Inquiry state changed; refresh before merging');
          }
          throw error;
        }
      }),
      sideEffects: async (merge) => {
        await this.audit(undefined, verifiedActor.name, `Merged inquiry from ${sourceName} into ${primaryInquiryId} (${merge.matchBasis})`, {
          actorRole: verifiedActor.role,
          actorEmail: verifiedActor.email,
          actionType: AuditActionType.Update,
          category: AuditCategory.Events,
          affectedType: 'inquiry',
          affectedId: input.sourceInquiryId,
          metadata: {
            actorId: verifiedActor.id,
            primaryInquiryId,
            matchBasis: merge.matchBasis,
            reason: input.reason,
          },
        });
      },
      project: (merge) => merge,
    });
  }

  private async sendConformeReminderForInquiry(
    inquiryId: string,
    actor: (ResolvedEventOpsActor & { id: string; verified: true }) | 'System',
  ) {
    let inquiry: OpsInquiry | null = null;
    let expectedLastReminderAt: Date | null = null;
    const now = new Date();

    return this.workflowCommandService.execute<OpsInquiry>({
      name: 'send_conforme_reminder',
      validateState: async () => {
        inquiry = await this.prisma.opsInquiry.findUnique({ where: { id: inquiryId } });
        if (!inquiry) throw new NotFoundException('Inquiry not found');
        if (inquiry.status !== 'accepted') {
          throw new BadRequestException('Conforme reminders only apply to accepted inquiries');
        }
        if (inquiry.conformeSignedAt) {
          throw new BadRequestException('Conforme has already been signed');
        }
        if (!inquiry.conformeSentAt) {
          throw new BadRequestException('Conforme must be sent before a follow-up reminder');
        }
        expectedLastReminderAt = inquiry.lastConformeReminderAt;
        if (actor === 'System') {
          const reminderBase = expectedLastReminderAt ?? inquiry.conformeSentAt;
          if (addDays(reminderBase, inquiry.followUpIntervalDays) > now) {
            throw new ConflictException('The conforme reminder window is not due');
          }
        }
      },
      write: async () => {
        if (!inquiry?.conformeSentAt) throw new NotFoundException('Inquiry not found');
        const claimed = await this.prisma.$transaction((tx) => claimConformeReminderWindow(
          tx,
          this.notificationOutboxWriter,
          {
            inquiryId,
            conformeSentAt: inquiry!.conformeSentAt!,
            expectedLastReminderAt,
            now,
            messages: [
              { recipient: inquiry!.email, message: conformeReminderText(clientLanguageOf(inquiry!)), channel: 'email' },
              { recipient: inquiry!.email, message: conformeReminderText(clientLanguageOf(inquiry!)), channel: 'viber' },
            ],
          },
        ));
        return claimed.inquiry;
      },
      sideEffects: async (updated) => {
        const actorName = actor === 'System' ? actor : actor.name;
        const actorRole = actor === 'System' ? OpsUserRole.System : actor.role;
        const actorEmail = actor === 'System' ? undefined : actor.email;
        const actorId = actor === 'System' ? null : actor.id;
        await this.audit(undefined, actorName, `Queued conforme follow-up reminder for ${updated.clientName}`, {
          actorRole,
          actorEmail,
          actionType: AuditActionType.Create,
          category: AuditCategory.Events,
          affectedType: 'inquiry',
          affectedId: inquiryId,
          metadata: {
            actorId,
            reminderWindowAt: expectedLastReminderAt?.toISOString() ?? inquiry?.conformeSentAt?.toISOString(),
          },
        });
      },
    });
  }

  /** The person who caused the invitation, so the audit trail names them rather than a generic system actor. */
  private invitationActorFor(actor: ResolvedEventOpsActor): AccountInvitationActor {
    const verified = this.requireVerifiedActor(actor);
    return { id: verified.id, name: verified.name, role: verified.role };
  }

  private requireVerifiedActor(actor: ResolvedEventOpsActor | undefined): ResolvedEventOpsActor & { id: string; verified: true } {
    if (!actor) {
      throw new ForbiddenException('A verified actor is required for this inquiry action');
    }
    const id = actor.id?.trim();
    const name = actor.name?.trim();
    if (actor.verified !== true || !id || !name) {
      throw new ForbiddenException('A verified actor is required for this inquiry action');
    }
    return { ...actor, id, name, verified: true };
  }

  private audit(
    eventId: string | undefined,
    actor: string,
    action: string,
    options: {
      actorRole?: string;
      actorEmail?: string;
      actionType?: string;
      category?: string;
      affectedType?: string;
      affectedId?: string;
      affectedLabel?: string;
      metadata?: Record<string, unknown>;
      severity?: string;
    } = {},
  ) {
    return writeAudit(this.auditWriter, eventId, actor, action, options);
  }

  private notifyClientDeclined(inquiry: OpsInquiry, declineReason: string | undefined) {
    return writeNotification(
      this.notificationOutboxWriter,
      undefined,
      inquiry.email,
      inquiryDeclinedMessage(inquiry.eventName, declineReason, clientLanguageOf(inquiry)),
      'email',
      { idempotencyKey: `inquiry-declined:${inquiry.id}` },
    );
  }

  private notifyPmcmTriage(inquiryId: string, kind: 'duplicate' | 'high-fit', message: string) {
    return writeNotification(
      this.notificationOutboxWriter,
      undefined,
      PMCM_INQUIRY_NOTIFICATION_RECIPIENT,
      message,
      'email',
      { idempotencyKey: `inquiry-triage:${inquiryId}:${kind}` },
    );
  }

  private notify(
    eventId: string | undefined,
    recipient: string,
    message: string,
    channel: 'email' | 'viber' = 'email',
  ) {
    return writeNotification(this.notificationOutboxWriter, eventId, recipient, message, channel);
  }
}
