import type { PrismLifecycleStage, PrismStageChecklistItem } from '@prism/types';
import { countNoun } from '@prism/kernel/shared';

/** What the overview needs to say which steps finish the event's current stage. Counts and a few states, never rows. */
export type StageChecklistInputs = {
  stage: PrismLifecycleStage;
  /** Philippine calendar day, `YYYY-MM-DD`, for what is due or late. */
  todayKey: string;
  briefingsCount: number;
  ocularVisit: { status: string; scheduledAt: string | null } | null;
  quoteRequestsCount: number;
  openQuoteRequestsCount: number;
  quotesReceivedCount: number;
  selectedSupplierCount: number;
  issuedProposalCount: number;
  proposalClientStatus: string | null;
  proposalApprovedAt: string | null;
  conforme: { status: string; createdAt: string; completedAt: string | null } | null;
  /** The client's portal invitation, so a waiting briefing says whether the client has even opened it. */
  invitation: { status: string; sentAt: string | null; openedAt: string | null } | null;
  lastConformeReminderAt: string | null;
  billingStatementsCount: number;
  nextUnpaidMilestone: { label: string; remainingBalance: number; dueDate: string } | null;
  coordinatorAssignmentsCount: number;
  pendingCoordinatorCount: number;
  approvedFloorplan: boolean;
  floorPlanDraftsCount: number;
  runSheetSegmentsCount: number;
  guestRosterCount: number;
  openTaskCount: number;
  openIssueCount: number;
  guestCheckInsCount: number;
  closeGates: Array<{ key: string; label: string; passed: boolean; detail?: string }>;
};

const peso = (amount: number) => `₱${amount.toLocaleString('en-PH')}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
const dateKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const daysBetween = (fromKey: string, toKey: string) => Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86_400_000);

type Item = PrismStageChecklistItem;

/** Whether the client has the portal invitation the briefing waits on: sent, opened, expired or never sent. */
function invitationLine(invitation: StageChecklistInputs['invitation']): string {
  if (!invitation || invitation.status === 'not_sent') return 'invitation not sent';
  if (invitation.status === 'expired') return 'invitation expired';
  if (invitation.openedAt) return `invitation opened ${day(invitation.openedAt)}`;
  return invitation.sentAt ? `invitation sent ${day(invitation.sentAt)}, not opened` : 'invitation sent, not opened';
}

function briefingProposal(input: StageChecklistInputs): Item[] {
  const visit = input.ocularVisit;
  const visitCleared = visit?.status === 'completed' || visit?.status === 'waived';
  const issued = input.issuedProposalCount > 0;
  return [
    input.briefingsCount > 0
      ? { key: 'briefing', label: 'Client briefing', detail: 'On file', status: 'done', targetTab: 'briefing' }
      : { key: 'briefing', label: 'Client briefing', detail: `Waiting for the client · ${invitationLine(input.invitation)}`, status: 'waiting', targetTab: 'briefing' },
    {
      key: 'ocular-visit',
      label: 'Ocular visit',
      detail: visitCleared
        ? visit?.status === 'waived' ? 'Waived' : 'Done'
        : visit?.status === 'scheduled' && visit.scheduledAt ? `Scheduled ${day(visit.scheduledAt)}` : visit?.status === 'requested' ? 'The client asked for one' : 'The official floor plan waits for it',
      status: visitCleared ? 'done' : visit?.status === 'scheduled' ? 'waiting' : 'todo',
      targetTab: 'overview',
    },
    {
      key: 'supplier-quotes',
      label: 'Supplier quotes',
      detail: input.quoteRequestsCount === 0
        ? 'No quote requests yet'
        : `${countNoun(input.quotesReceivedCount, 'quote')} in from ${countNoun(input.quoteRequestsCount, 'request')}`,
      status: input.quotesReceivedCount > 0 ? 'done' : input.quoteRequestsCount > 0 ? 'waiting' : 'todo',
      targetTab: 'suppliers',
    },
    {
      key: 'proposal',
      label: 'Proposal',
      detail: issued ? `Version ${input.issuedProposalCount} issued` : 'Not issued yet',
      status: issued && input.proposalClientStatus !== 'revision_requested' ? 'done' : 'todo',
      targetTab: 'briefing',
    },
    {
      key: 'client-approval',
      label: 'Client approval',
      detail: !issued ? 'After you issue the proposal' : input.proposalClientStatus === 'revision_requested' ? 'The client asked for changes' : 'Waiting for the client',
      status: !issued ? 'later' : input.proposalClientStatus === 'revision_requested' ? 'todo' : 'waiting',
      targetTab: 'briefing',
    },
  ];
}

function conforme(input: StageChecklistInputs): Item[] {
  const execution = input.conforme;
  const waitingDays = execution && execution.status !== 'completed' ? daysBetween(dateKey(execution.createdAt), input.todayKey) : 0;
  return [
    { key: 'proposal-approved', label: 'Proposal approved', detail: input.proposalApprovedAt ? `Approved ${day(input.proposalApprovedAt)}` : 'Approved', status: 'done', targetTab: 'briefing' },
    execution
      ? { key: 'conforme-sent', label: 'Conforme signed and sent', detail: `Sent ${day(execution.createdAt)}`, status: 'done', targetTab: 'overview' }
      : { key: 'conforme-sent', label: 'Conforme', detail: 'Prepare it from the approved proposal, sign it and send it', status: 'todo', targetTab: 'overview' },
    {
      key: 'client-signature',
      label: 'Client signature',
      detail: !execution
        ? 'After you send the conforme'
        : execution.status === 'completed'
          ? 'Signed'
          : `Waiting ${countNoun(waitingDays, 'day')} · ${input.lastConformeReminderAt ? `last reminder ${day(input.lastConformeReminderAt)}` : 'no reminder yet'}`,
      status: !execution ? 'later' : execution.status === 'completed' ? 'done' : waitingDays >= 5 ? 'late' : 'waiting',
      targetTab: 'overview',
    },
    {
      key: 'downpayment',
      label: 'Downpayment statement',
      detail: input.billingStatementsCount > 0 ? 'Sent to the client' : 'Goes out automatically when the client signs',
      status: input.billingStatementsCount > 0 ? 'done' : 'later',
      targetTab: 'billing',
    },
  ];
}

function money(input: StageChecklistInputs): Item {
  const next = input.nextUnpaidMilestone;
  if (!next) {
    return input.billingStatementsCount > 0
      ? { key: 'billing', label: 'Client payments', detail: 'Paid so far', status: 'done', targetTab: 'billing' }
      : { key: 'billing', label: 'Billing statement', detail: 'Not issued yet', status: 'todo', targetTab: 'billing' };
  }
  const dueKey = dateKey(next.dueDate);
  const days = daysBetween(input.todayKey, dueKey);
  const when = days < 0 ? `${countNoun(-days, 'day')} late` : days === 0 ? 'due today' : `due in ${countNoun(days, 'day')}`;
  return {
    key: 'billing',
    label: `${next.label} ${peso(next.remainingBalance)}`,
    detail: `Due ${day(next.dueDate)} · ${when}`,
    status: days < 0 ? 'late' : days <= 7 ? 'todo' : 'waiting',
    targetTab: 'billing',
  };
}

function prePlanning(input: StageChecklistInputs): Item[] {
  const openRequests = input.openQuoteRequestsCount;
  return [
    money(input),
    {
      key: 'suppliers',
      label: 'Suppliers booked',
      detail: input.selectedSupplierCount === 0 && openRequests === 0
        ? 'No suppliers yet'
        : `${countNoun(input.selectedSupplierCount, 'supplier')} booked${openRequests ? ` · ${countNoun(openRequests, 'request')} open` : ''}`,
      status: input.selectedSupplierCount > 0 && openRequests === 0 ? 'done' : input.selectedSupplierCount === 0 && openRequests === 0 ? 'todo' : 'waiting',
      targetTab: 'suppliers',
    },
    {
      key: 'coordinators',
      label: 'Coordinators',
      detail: input.coordinatorAssignmentsCount === 0
        ? 'Nobody assigned yet'
        : input.pendingCoordinatorCount > 0 ? `${countNoun(input.pendingCoordinatorCount, 'assignment')} not confirmed yet` : `${countNoun(input.coordinatorAssignmentsCount, 'coordinator')} confirmed`,
      status: input.coordinatorAssignmentsCount === 0 ? 'todo' : input.pendingCoordinatorCount > 0 ? 'waiting' : 'done',
      targetTab: 'coordinators',
    },
    {
      key: 'floorplan',
      label: 'Official floor plan',
      detail: input.approvedFloorplan ? 'Approved' : input.floorPlanDraftsCount > 0 ? `${countNoun(input.floorPlanDraftsCount, 'draft')}, none approved` : 'Not started',
      status: input.approvedFloorplan ? 'done' : 'todo',
      targetTab: 'floorplans',
    },
    {
      key: 'run-sheet',
      label: 'Run sheet',
      detail: input.runSheetSegmentsCount > 0 ? `${countNoun(input.runSheetSegmentsCount, 'segment')} planned` : 'Not started',
      status: input.runSheetSegmentsCount > 0 ? 'done' : 'todo',
      targetTab: 'live-ops',
    },
    {
      key: 'guest-roster',
      label: 'Guest list',
      detail: input.guestRosterCount > 0 ? `${countNoun(input.guestRosterCount, 'guest')} on the roster` : 'Not imported yet',
      status: input.guestRosterCount > 0 ? 'done' : 'todo',
      targetTab: 'registration',
    },
  ];
}

function onsite(input: StageChecklistInputs): Item[] {
  return [
    {
      key: 'issues',
      label: 'Urgent issues',
      detail: input.openIssueCount > 0 ? `${countNoun(input.openIssueCount, 'issue')} open` : 'None open',
      status: input.openIssueCount > 0 ? 'late' : 'done',
      targetTab: 'live-ops',
    },
    {
      key: 'tasks',
      label: 'Onsite tasks',
      detail: input.openTaskCount > 0 ? `${countNoun(input.openTaskCount, 'task')} open` : 'All done',
      status: input.openTaskCount > 0 ? 'todo' : 'done',
      targetTab: 'live-ops',
    },
    {
      key: 'check-in',
      label: 'Guest check-in',
      detail: input.guestRosterCount > 0 ? `${input.guestCheckInsCount} of ${input.guestRosterCount} checked in` : `${countNoun(input.guestCheckInsCount, 'guest')} checked in`,
      status: 'waiting',
      targetTab: 'registration',
    },
    money(input),
  ];
}

/** The close gates PMCM must pass to archive, each named as PMCM reads it. */
function postEvent(input: StageChecklistInputs): Item[] {
  const tab: Record<string, string> = { billing: 'billing', requested_files: 'files', issues: 'live-ops' };
  return input.closeGates.map((gate) => ({
    key: gate.key,
    label: gate.label,
    detail: gate.detail ?? (gate.passed ? 'Passed' : 'Still open'),
    status: gate.passed ? 'done' : 'todo',
    targetTab: tab[gate.key] ?? 'closure',
  }));
}

/**
 * The steps that finish the event's current lifecycle stage, in the order the work happens. Accepting the inquiry is
 * decided in Inquiries before the event exists, so an event starts at briefing and proposal.
 */
export function buildStageChecklist(input: StageChecklistInputs): Item[] {
  switch (input.stage) {
    case 'inquiry':
    case 'briefing_proposal':
      return briefingProposal(input);
    case 'conforme':
      return conforme(input);
    case 'planning':
      return prePlanning(input);
    case 'event_day':
      return onsite(input);
    case 'closure_archive':
      return postEvent(input);
  }
}
