import {
  decideFreezeExceptionSchema,
  conformeApproverSchema,
  withdrawAddendumSchema,
  issueAddendumSchema,
  recordEventDecisionSchema,
  freezeEventSchema,
  requestFreezeExceptionSchema,
  type ConformeApproverInput,
  type DecideFreezeExceptionInput,
  type FreezeEventInput,
  type RequestFreezeExceptionInput,
  type WithdrawAddendumInput,
  type PrismSupplierQuote,
} from "@prism/types";
import { changeRegisterRepository } from "../data/change-register-repository";
import { issueAddendumBody, issueAddendumProblems, wholePesos, type IssueAddendumDraft, type RecordDecisionDraft } from "../model/change-register-rules";

function parseOrThrow<T>(result: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } }): T {
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "Check the highlighted fields and try again.");
  return result.data;
}

/** PMCM issues a pending addendum; it changes billing and supplier amounts only once the client signs it. */
export function issueAddendumUseCase(eventId: string, draft: IssueAddendumDraft, bookedQuotes: readonly PrismSupplierQuote[], options: { frozen: boolean }) {
  const problem = issueAddendumProblems(draft, bookedQuotes, options.frozen)[0];
  if (problem) throw new Error(problem);
  return changeRegisterRepository.issueAddendum(eventId, parseOrThrow(issueAddendumSchema.safeParse(issueAddendumBody(draft, bookedQuotes))));
}

/** UAT CON-3: PMCM signs the addendum in the conforme's format and sends it; the client's signature completes it. */
export function sendAddendumUseCase(eventId: string, addendumId: string, approver: ConformeApproverInput) {
  return changeRegisterRepository.sendAddendum(eventId, addendumId, parseOrThrow(conformeApproverSchema.safeParse(approver)));
}

/** PMCM closes a pending addendum with a reason. The server refuses it once the addendum is effective. */
export function withdrawAddendumUseCase(eventId: string, addendumId: string, draft: WithdrawAddendumInput) {
  return changeRegisterRepository.withdrawAddendum(eventId, addendumId, parseOrThrow(withdrawAddendumSchema.safeParse(draft)));
}

export function freezeScopeUseCase(eventId: string, draft: FreezeEventInput) {
  return changeRegisterRepository.freeze(eventId, parseOrThrow(freezeEventSchema.safeParse(draft)));
}

export function requestFreezeExceptionUseCase(eventId: string, draft: RequestFreezeExceptionInput) {
  return changeRegisterRepository.requestException(eventId, parseOrThrow(requestFreezeExceptionSchema.safeParse(draft)));
}

export function decideFreezeExceptionUseCase(eventId: string, exceptionId: string, draft: DecideFreezeExceptionInput) {
  return changeRegisterRepository.decideException(eventId, exceptionId, parseOrThrow(decideFreezeExceptionSchema.safeParse(draft)));
}

/**
 * Records a cancellation or postponement. On a frozen event the decision must name an unused approval; the
 * server enforces the same rule, so this check only avoids a round trip with a clear message.
 */
export function recordEventDecisionUseCase(eventId: string, draft: RecordDecisionDraft, options: { frozen: boolean }) {
  if (options.frozen && !draft.freezeExceptionId) {
    throw new Error("Choose an approved freeze exception before recording this decision on a frozen event.");
  }
  const { cancellationFeePesos, ...decision } = draft;
  const cancellationFeeAmount = wholePesos(cancellationFeePesos);
  if (!Number.isFinite(cancellationFeeAmount)) {
    throw new Error("Enter the cancellation fee in whole pesos, for example 12,500, or leave it blank for no fee.");
  }
  return changeRegisterRepository.recordDecision(eventId, parseOrThrow(recordEventDecisionSchema.safeParse({ ...decision, cancellationFeeAmount })));
}
