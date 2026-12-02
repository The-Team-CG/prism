import { resolvePrismApiBaseUrl } from "@prism/api-client";
import { eventApi, pmcmApi } from "@/lib/prism-api";
import type {
  DecideFreezeExceptionInput,
  ConformeApproverInput,
  PrismAddendumConformeExecution,
  RecordEventDecisionInput,
  FreezeEventInput,
  PrismAddendum,
  PrismEventFreezeException,
  RequestFreezeExceptionInput,
  WithdrawAddendumInput,
  IssueAddendumInput,
  PrismDocument,
  PrismSupplierQuote,
} from "@prism/types";

export const changeRegisterRepository = {
  async load(eventId: string): Promise<{ addenda: PrismAddendum[]; exceptions: PrismEventFreezeException[]; documents: PrismDocument[]; bookedQuotes: PrismSupplierQuote[]; contractTotal: number | null }> {
    const [addenda, exceptions, workspace] = await Promise.all([
      eventApi.events.addenda(eventId),
      eventApi.events.freezeExceptions(eventId),
      eventApi.pmcm.eventWorkspace(eventId),
    ]);
    const approvedSources = workspace.billingSources.filter((source) => source.status === "approved");
    return {
      addenda,
      exceptions,
      documents: workspace.documents,
      bookedQuotes: workspace.supplierQuotes.filter((quote) => quote.status === "selected"),
      contractTotal: approvedSources.length ? approvedSources.reduce((sum, source) => sum + source.totalAmount, 0) : null,
    };
  },
  issueAddendum(eventId: string, input: IssueAddendumInput): Promise<PrismAddendum> {
    return eventApi.events.issueAddendum(eventId, input);
  },
  freeze(eventId: string, input: FreezeEventInput) {
    return eventApi.events.freeze(eventId, input);
  },
  requestException(eventId: string, input: RequestFreezeExceptionInput) {
    return eventApi.events.requestFreezeException(eventId, input);
  },
  decideException(eventId: string, exceptionId: string, input: DecideFreezeExceptionInput) {
    return eventApi.events.decideFreezeException(eventId, exceptionId, input);
  },
  cancellationSummary(eventId: string) {
    return eventApi.lifecycle.cancellationSummary(eventId);
  },
  recordDecision(eventId: string, input: RecordEventDecisionInput) {
    return eventApi.events.recordDecision(eventId, input);
  },
  /** PMCM signs the addendum as approver and sends it to the client, whose signature completes it. */
  sendAddendum(eventId: string, addendumId: string, approver: ConformeApproverInput): Promise<PrismAddendumConformeExecution> {
    return pmcmApi.addendumConforme.prepare({ params: { eventId, addendumId }, body: { approver } });
  },
  /** The addendum's PDF in the conforme layout; the session cookie authorises the download. */
  addendumPdfUrl(eventId: string, addendumId: string) {
    return `${resolvePrismApiBaseUrl()}/events/${encodeURIComponent(eventId)}/addenda/${encodeURIComponent(addendumId)}/conforme-execution/pdf`;
  },
  withdrawAddendum(eventId: string, addendumId: string, input: WithdrawAddendumInput): Promise<PrismAddendum> {
    return eventApi.events.withdrawAddendum(eventId, addendumId, input);
  },
};
