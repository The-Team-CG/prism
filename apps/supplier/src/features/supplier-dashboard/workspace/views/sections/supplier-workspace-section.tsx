"use client";

import type { FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@prism/ui/components/empty";
import type { PrismAuthenticatedSession } from "@prism/types";
import type { PrismSupplierWorkflowWorkspace } from "@prism/types";
import type {
  PrismSupplierQuote,
  PrismSupplierQuoteRequest,
  PrismSupplierReadinessBoard,
  QuoteFormState,
  SupplierDashboardSection,
  SupplierWorkspace,
} from "../../model/supplier-workspace-types";
import type { SupplierWithdrawalForm } from "../../model/supplier-workspace-rules";
import { BookingsPage } from "./bookings-page";
import { BookingPage } from "./booking-page";
import { CalendarPage } from "./calendar-page";
import { DashboardPage } from "./dashboard-page";
import { FilesPage } from "./files-page";
import { MessagesPage } from "./messages-page";
import { PaymentsPage } from "./payments-page";
import { ProfilePage } from "./profile-page";
import { RequestsPage } from "./requests-page";
import { SupplierPrivacyRequestsView } from "../../../privacy";
import { SupplierAccountView } from "../../../account";
import { SupplierNotificationsView } from "../../../notifications";
import { SupportPage } from "./support-page";
import { Card, CardBody } from "./shell-ui";

export type SupplierWorkspaceSectionProps = {
  section: SupplierDashboardSection;
  /** One booking's own page, inside Bookings. */
  bookingId?: string;
  session: PrismAuthenticatedSession;
  workspace: SupplierWorkspace | null;
  workflowWorkspace: PrismSupplierWorkflowWorkspace | null;
  /** Payout releases PMCM sent since the supplier last opened Payments. */
  freshPayouts?: ReadonlySet<string>;
  error: string | null;
  quoteByRequest: Map<string, PrismSupplierQuote>;
  openRequests: PrismSupplierQuoteRequest[];
  selectedRequests: PrismSupplierQuoteRequest[];
  selectedQuotes: PrismSupplierQuote[];
  quoteNeedingSubmission: number;
  handoffPending: number;
  needsActionCount: number;
  eventsThisMonth: number;
  readinessBoard: PrismSupplierReadinessBoard | null;
  forms: Record<string, QuoteFormState>;
  busy: string | null;
  readinessNotes: Record<string, string>;
  statusNotes: Record<string, string>;
  onNavigate: (section: SupplierDashboardSection) => void;
  onRefresh: () => void;
  onUpdateForm: (id: string, patch: Partial<QuoteFormState>) => void;
  onSubmitQuote: (ev: FormEvent<HTMLFormElement>, req: PrismSupplierQuoteRequest) => void;
  onReadinessNoteChange: (id: string, v: string) => void;
  onStatusNoteChange: (id: string, v: string) => void;
  onConfirmAssignment: (req: PrismSupplierQuoteRequest) => void;
  onWithdraw: (req: PrismSupplierQuoteRequest, form: SupplierWithdrawalForm) => void;
  onConfirmReadiness: (req: PrismSupplierQuoteRequest) => void;
  onSaveContract: (req: PrismSupplierQuoteRequest, file: File, contractTotal: number) => void;
  onUpdateStatus: (req: PrismSupplierQuoteRequest, status: string, photo?: File) => void;
  onAcknowledgeSchedule: (requestId: string, revision: number) => void;
  onRequestScheduleChange: (requestId: string, revision: number, reason: string) => void;
  onUpdateProgress: (taskId: string, note: string) => void;
  onSubmitCreativeTask: (requestId: string, taskId: string, note: string, file?: File) => void;
  onDownloadObject: (objectId: string) => void;
};

type SectionRenderer = (props: SupplierWorkspaceSectionProps & { workspace: SupplierWorkspace }) => React.ReactNode;

const SECTION_RENDERERS: Record<SupplierDashboardSection, SectionRenderer> = {
  dashboard: (p) => (
    <DashboardPage
      readinessBoard={p.readinessBoard}
      quoteByRequest={p.quoteByRequest}
      workspace={p.workspace}
      workflowWorkspace={p.workflowWorkspace}
      supplierName={p.workspace.supplier.name}
      refreshing={p.busy === "refresh"}
      onRefresh={p.onRefresh}
    />
  ),
  requests: (p) => (
    <RequestsPage
      workspace={p.workspace}
      quoteByRequest={p.quoteByRequest}
      readinessBoard={p.readinessBoard}
      forms={p.forms}
      busy={p.busy}
      onUpdateForm={p.onUpdateForm}
      onSubmitQuote={p.onSubmitQuote}
    />
  ),
  bookings: (p) => p.bookingId ? (
    <BookingPage
      bookingId={p.bookingId}
      selectedRequests={p.selectedRequests}
      quoteByRequest={p.quoteByRequest}
      readinessBoard={p.readinessBoard}
      readinessNotes={p.readinessNotes}
      workflowWorkspace={p.workflowWorkspace}
      statusNotes={p.statusNotes}
      busy={p.busy}
      onReadinessNoteChange={p.onReadinessNoteChange}
      onStatusNoteChange={p.onStatusNoteChange}
      onConfirmAssignment={p.onConfirmAssignment}
      onWithdraw={p.onWithdraw}
      onConfirmReadiness={p.onConfirmReadiness}
      onSaveContract={p.onSaveContract}
      onUpdateStatus={p.onUpdateStatus}
      onAcknowledgeSchedule={p.onAcknowledgeSchedule}
      onRequestScheduleChange={p.onRequestScheduleChange}
      onUpdateProgress={p.onUpdateProgress}
      onSubmitCreativeTask={p.onSubmitCreativeTask}
      onDownloadObject={p.onDownloadObject}
    />
  ) : (
    <BookingsPage
      selectedRequests={p.selectedRequests}
      session={p.session}
      readinessBoard={p.readinessBoard}
      readinessNotes={p.readinessNotes}
      workflowWorkspace={p.workflowWorkspace}
      statusNotes={p.statusNotes}
      busy={p.busy}
      onReadinessNoteChange={p.onReadinessNoteChange}
      onStatusNoteChange={p.onStatusNoteChange}
      onConfirmAssignment={p.onConfirmAssignment}
      onWithdraw={p.onWithdraw}
      onConfirmReadiness={p.onConfirmReadiness}
      onSaveContract={p.onSaveContract}
      onUpdateStatus={p.onUpdateStatus}
      onAcknowledgeSchedule={p.onAcknowledgeSchedule}
      onRequestScheduleChange={p.onRequestScheduleChange}
      onUpdateProgress={p.onUpdateProgress}
      onSubmitCreativeTask={p.onSubmitCreativeTask}
      onDownloadObject={p.onDownloadObject}
    />
  ),
  calendar: (p) => <CalendarPage workspace={p.workspace} readinessBoard={p.readinessBoard} workflowWorkspace={p.workflowWorkspace} />,
  messages: (p) => <MessagesPage session={p.session} selectedRequests={p.selectedRequests} readinessBoard={p.readinessBoard} />,
  payments: (p) => <PaymentsPage workspace={p.workspace} workflowWorkspace={p.workflowWorkspace} selectedQuotes={p.selectedQuotes} readinessBoard={p.readinessBoard} freshPayouts={p.freshPayouts} />,
  files: (p) => <FilesPage workspace={p.workspace} session={p.session} workflowWorkspace={p.workflowWorkspace} readinessBoard={p.readinessBoard} onDownloadObject={p.onDownloadObject} />,
  profile: (p) => <ProfilePage supplier={p.workspace.supplier} session={p.session} quotes={p.workspace.supplierQuotes} bookings={p.selectedRequests} readinessBoard={p.readinessBoard} />,
  privacy: () => <SupplierPrivacyRequestsView />,
  account: () => <SupplierAccountView />,
  notifications: (p) => <SupplierNotificationsView session={p.session} />,
  support: (p) => <SupportPage hasBookings={p.selectedRequests.length > 0} />,
};

export function SupplierWorkspaceSection(props: SupplierWorkspaceSectionProps) {
  if (!props.workspace) {
    return props.error ? (
      <Card>
        <CardBody>
          <Empty className="border-0 p-6 md:p-8">
            <EmptyHeader>
              <EmptyMedia variant="icon"><ShieldCheck /></EmptyMedia>
              <EmptyTitle>Unable to load workspace</EmptyTitle>
              <EmptyDescription>{props.error}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardBody>
      </Card>
    ) : null;
  }
  return SECTION_RENDERERS[props.section]({ ...props, workspace: props.workspace });
}
