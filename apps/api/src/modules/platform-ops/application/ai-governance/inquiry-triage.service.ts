import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService, toPrismaJson } from '@prism/kernel/database';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import {
  inquiryTriageInputSchema,
  inquiryTriageResultSchema,
  type InquiryTriageInput,
  type InquiryTriageRequest,
  type InquiryTriageReview,
  type PrismVerifiedEventActor,
} from '@prism/types';
import { randomUUID } from 'node:crypto';
import { AI_GATEWAY, type AiGateway } from '../../contracts/ai-governance/ai-gateway.port';
import {
  PLATFORM_REFERENCE_READ_MODEL,
  type AiInquiryTriageSource,
  type PlatformReferenceReadModel,
} from '@prism/contexts/read-models';
import { aiRunFailureToHttpException } from './ai-run-failure';
import { AI_GATEWAY_RUNTIME_CONFIG, type AiGatewayRuntimeConfig } from './gateway/ai-gateway.config';

export const INQUIRY_TRIAGE_FEATURE = 'FR-AI-01';
export const INQUIRY_TRIAGE_KEY_PREFIX = 'inquiry-triage:';
const TRIAGE_FEATURE = INQUIRY_TRIAGE_FEATURE;
const TRIAGE_KEY_PREFIX = INQUIRY_TRIAGE_KEY_PREFIX;
const MESSAGE_LIMIT = 4_000;
const REFERRAL_LIMIT = 1_000;
const MS_PER_DAY = 86_400_000;
const AUTO_TRIAGE_LOOKBACK_MS = MS_PER_DAY;
const AUTO_TRIAGE_BATCH = 20;
export const AUTO_TRIAGE_REQUESTER = 'P.R.I.S.M (automatic)';

export function buildInquiryTriageInput(source: AiInquiryTriageSource, now: Date): InquiryTriageInput {
  return inquiryTriageInputSchema.parse({
    inquiryId: source.id,
    eventType: source.eventType,
    clientType: source.clientType,
    eventDate: source.eventDate.toISOString().slice(0, 10),
    daysUntilEvent: Math.ceil((source.eventDate.getTime() - now.getTime()) / MS_PER_DAY),
    hasOrganization: source.hasOrganization,
    source: source.source,
    referralDetails: source.referralDetails.slice(0, REFERRAL_LIMIT),
    message: source.message.slice(0, MESSAGE_LIMIT),
    duplicateInquiryCount: source.duplicateInquiryCount,
    previouslyDeclined: source.previouslyDeclined,
  });
}

@Injectable()
export class InquiryTriageService {
  private readonly logger = new Logger(InquiryTriageService.name);
  private readonly autoAttempted = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AI_GATEWAY) private readonly aiGateway: AiGateway,
    private readonly access: EventAccessPolicyService,
    @Inject(PLATFORM_REFERENCE_READ_MODEL) private readonly references: PlatformReferenceReadModel,
    @Inject(AI_GATEWAY_RUNTIME_CONFIG) private readonly runtime: Pick<AiGatewayRuntimeConfig, 'liveUseCases'>,
  ) {}

  async triageNewInquiries(now = new Date()): Promise<number> {
    if (!this.runtime.liveUseCases.has('inquiry.triage')) return 0;
    const candidates = (await this.references.findNewInquiryIdsSince(new Date(now.getTime() - AUTO_TRIAGE_LOOKBACK_MS), AUTO_TRIAGE_BATCH))
      .filter((id) => !this.autoAttempted.has(id));
    if (candidates.length === 0) return 0;
    const advised = await this.prisma.opsAiApprovalRecord.findMany({
      where: { featureName: TRIAGE_FEATURE, OR: candidates.map((id) => ({ sourceDispatchId: { startsWith: `${TRIAGE_KEY_PREFIX}${id}:` } })) },
      select: { sourceDispatchId: true },
    });
    const pending = candidates.filter((id) => !advised.some((row) => row.sourceDispatchId?.startsWith(`${TRIAGE_KEY_PREFIX}${id}:`)));
    let scored = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: at most one batch of new inquiries, one provider call each, one at a time.
    for (const inquiryId of pending) {
      this.autoAttempted.add(inquiryId);
      try {
        await this.triage(inquiryId, AUTO_TRIAGE_REQUESTER);
        scored += 1;
      } catch (error) {
        this.logger.warn(`Automatic triage skipped an inquiry: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return scored;
  }

  async latest(inquiryId: string, verifiedActor: PrismVerifiedEventActor): Promise<InquiryTriageReview | null> {
    await this.requirePmcm(verifiedActor);
    const record = await this.prisma.opsAiApprovalRecord.findFirst({
      where: { featureName: TRIAGE_FEATURE, sourceDispatchId: { startsWith: `${TRIAGE_KEY_PREFIX}${inquiryId}:` } },
      orderBy: { requestedAt: 'desc' },
      include: { auditLog: { select: { requestId: true, modelVersion: true } } },
    });
    if (!record) return null;
    const payload = (record.reviewPayload ?? {}) as { result?: unknown };
    const result = inquiryTriageResultSchema.safeParse(payload.result);
    if (!result.success || !record.auditLog.requestId) return null;
    return {
      reviewId: record.id,
      inquiryId,
      result: result.data,
      requestedAt: record.requestedAt.toISOString(),
      requestedBy: record.requestedBy,
      requestId: record.auditLog.requestId,
      modelVersion: record.auditLog.modelVersion,
    };
  }

  async run(
    request: InquiryTriageRequest,
    verifiedActor: PrismVerifiedEventActor,
    signal?: AbortSignal,
  ): Promise<InquiryTriageReview> {
    const actor = await this.requirePmcm(verifiedActor);
    return this.triage(request.inquiryId, actor.name, signal);
  }

  private async triage(inquiryId: string, requestedBy: string, signal?: AbortSignal): Promise<InquiryTriageReview> {
    const source = await this.references.findInquiryTriageSource(inquiryId);
    if (!source) throw new NotFoundException('Inquiry not found');

    const requestedAt = new Date();
    const result = await this.aiGateway.run('inquiry.triage', buildInquiryTriageInput(source, requestedAt), { signal });
    if (result.outcome !== 'completed') throw aiRunFailureToHttpException(result);

    const { evidence } = result;
    const output = inquiryTriageResultSchema.parse(result.output);
    const reviewId = `aia_${randomUUID()}`;
    await this.prisma.opsAiApprovalRecord.create({
      data: {
        id: reviewId,
        aiAuditLogId: `aia_${evidence.requestId}`,
        featureName: TRIAGE_FEATURE,
        requestedBy,
        humanApproved: false,
        status: 'advisory',
        requestedAt,
        sourceDispatchId: `${TRIAGE_KEY_PREFIX}${inquiryId}:${evidence.requestId}`,
        reviewPayload: toPrismaJson({ inquiryId, result: output }),
      },
    });
    return {
      reviewId,
      inquiryId,
      result: output,
      requestedAt: requestedAt.toISOString(),
      requestedBy,
      requestId: evidence.requestId,
      modelVersion: evidence.responseModel ?? evidence.requestedModel,
    };
  }

  private async requirePmcm(verifiedActor: PrismVerifiedEventActor) {
    const actor = this.access.resolveActor({}, verifiedActor);
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin], 'inquiry triage');
    return actor;
  }
}
