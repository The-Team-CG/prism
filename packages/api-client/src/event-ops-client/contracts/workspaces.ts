import type {
  PrismSupplierQuote,
  SubmitSupplierQuoteInput,
  SupplierWithdrawalInput,
  ConfirmSupplierReadinessInput,
  CreateRegistrationPlatformInput,
  PrismBillingWorkspace,
  PrismClientActionCenter,
  PrismClientWorkspace,
  PrismDecisionLog,
  PrismDecisionLogQueryInput,
  PrismPmcmCommandInbox,
  PrismPmcmEventAttentionList,
  PrismPmcmClientActivity,
  PrismPmcmCalendar,
  PrismPmcmCommandInboxQueryInput,
  PrismPmcmClientFacts,
  PrismPmcmEventSummaries,
  PrismPmcmSupplierNextBookings,
  PrismPmcmFileSummaries,
  PmcmCalendarQuery,
  PrismPmcmEventWorkspace,
  PrismPmcmReference,
  PrismPmcmSupplierReadinessBoard,
  PrismRegistrationPlatform,
  PrismSupplierQuoteRequest,
  PrismSupplierReadinessBoard,
  PrismSupplierWorkspace,
  ImportHeadcountInput,
  UpdateRegistrationPlatformInput,
  UpdateRegistrationPlatformSetupInput,
  UpdateSupplierEventStatusInput,
} from "@prism/types";

export interface EventOpsWorkspacesContract {
  clientWorkspace: {
    detail(cursor?: string): Promise<PrismClientWorkspace>;
    actionCenter(): Promise<PrismClientActionCenter>;
  };

  billing: {
    list(): Promise<PrismBillingWorkspace>;
  };

  pmcm: {
    reference(): Promise<PrismPmcmReference>;
    commandInbox(query?: PrismPmcmCommandInboxQueryInput): Promise<PrismPmcmCommandInbox>;
    eventAttention(eventId?: string): Promise<PrismPmcmEventAttentionList>;
    clientActivity(eventId: string): Promise<PrismPmcmClientActivity>;
    eventSummaries(): Promise<PrismPmcmEventSummaries>;
    clientFacts(): Promise<PrismPmcmClientFacts>;
    supplierNextBookings(): Promise<PrismPmcmSupplierNextBookings>;
    fileSummaries(): Promise<PrismPmcmFileSummaries>;
    calendar(query: PmcmCalendarQuery): Promise<PrismPmcmCalendar>;
    decisionLog(eventId: string, query?: PrismDecisionLogQueryInput): Promise<PrismDecisionLog>;
    eventWorkspace(
      eventId: string,
    ): Promise<PrismPmcmEventWorkspace>;
    supplierReadiness(eventId: string): Promise<PrismPmcmSupplierReadinessBoard>;
    registrationPlatform(
      eventId: string,
    ): Promise<PrismRegistrationPlatform | null>;
    upsertRegistrationPlatform(
      eventId: string,
      input: CreateRegistrationPlatformInput,
    ): Promise<PrismRegistrationPlatform>;
    updateRegistrationPlatform(
      eventId: string,
      input: UpdateRegistrationPlatformInput,
    ): Promise<PrismRegistrationPlatform>;
    updateRegistrationPlatformSetup(
      eventId: string,
      input: UpdateRegistrationPlatformSetupInput,
    ): Promise<PrismRegistrationPlatform>;
    importHeadcount(
      eventId: string,
      input: ImportHeadcountInput,
    ): Promise<PrismRegistrationPlatform>;
  };

  supplierWorkspace: {
    detail(): Promise<PrismSupplierWorkspace>;
    readinessBoard(): Promise<PrismSupplierReadinessBoard>;
    confirmAssignment(
      requestId: string,
    ): Promise<PrismSupplierQuoteRequest>;
    withdraw(
      requestId: string,
      input: SupplierWithdrawalInput,
    ): Promise<PrismSupplierQuoteRequest>;
    confirmReadiness(
      requestId: string,
      input: ConfirmSupplierReadinessInput,
    ): Promise<PrismSupplierQuoteRequest>;
    updateEventStatus(
      requestId: string,
      input: UpdateSupplierEventStatusInput,
    ): Promise<PrismSupplierQuoteRequest>;
  };
}
