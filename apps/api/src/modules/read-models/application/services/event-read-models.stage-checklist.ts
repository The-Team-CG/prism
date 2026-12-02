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

function briefingItem(input: StageChecklistInputs): Item {
  if (input.briefingsCount > 0) return { key: 'briefing', label: 'Client briefing', detail: 'On file', status: 'done', targetTab: 'briefing' };
  return { key: 'briefing', label: 'Client briefing', detail: `Waiting for the client · ${invitationLine(input.invitation)}`, status: 'waiting', targetTab: 'briefing' };
}

/** The venue visit: done or waived, scheduled, asked for by the client, or still needed before the official plan. */
function ocularVisitItem(visit: StageChecklistInputs['ocularVisit']): Item {
  const item = { key: 'ocular-visit', label: 'Ocular visit', targetTab: 'overview' } as const;
  if (visit?.status === 'waived') return { ...item, detail: 'Waived', status: 'done' };
  if (visit?.status === 'completed') return { ...item, detail: 'Done', status: 'done' };
  if (visit?.status === 'scheduled') return { ...item, detail: visit.scheduledAt ? `Scheduled ${day(visit.scheduledAt)}` : 'The official floor plan waits for it', status: 'waiting' };
  return { ...item, detail: visit?.status === 'requested' ? 'The client asked for one' : 'The official floor plan waits for it', status: 'todo' };
}

function supplierQuotesItem(input: StageChecklistInputs): Item {
  const item = { key: 'supplier-quotes', label: 'Supplier quotes', targetTab: 'suppliers' } as const;
  if (input.quoteRequestsCount === 0) return { ...item, detail: 'No quote requests yet', status: input.quotesReceivedCount > 0 ? 'done' : 'todo' };
  return {
    ...item,
    detail: `${countNoun(input.quotesReceivedCount, 'quote')} in from ${countNoun(input.quoteRequestsCount, 'request')}`,
    status: input.quotesReceivedCount > 0 ? 'done' : 'waiting',
  };
}

function proposalItems(input: StageChecklistInputs): Item[] {
  const issued = input.issuedProposalCount > 0;
  const changesAsked = input.proposalClientStatus === 'revision_requested';
  const proposal: Item = {
    key: 'proposal',
    label: 'Proposal',
    detail: issued ? `Version ${input.issuedProposalCount} issued` : 'Not issued yet',
    status: issued && !changesAsked ? 'done' : 'todo',
    targetTab: 'briefing',
  };
  const approval = { key: 'client-approval', label: 'Client approval', targetTab: 'briefing' } as const;
  if (!issued) return [proposal, { ...approval, detail: 'After you issue the proposal', status: 'later' }];
  if (changesAsked) return [proposal, { ...approval, detail: 'The client asked for changes', status: 'todo' }];
  return [proposal, { ...approval, detail: 'Waiting for the client', status: 'waiting' }];
}

function briefingProposal(input: StageChecklistInputs): Item[] {
  return [briefingItem(input), ocularVisitItem(input.ocularVisit), supplierQuotesItem(input), ...proposalItems(input)];
}

/** The client's signature: after the conforme goes out, signed, or waiting (late after five days) with the last reminder. */
function clientSignatureItem(input: StageChecklistInputs): Item {
  const item = { key: 'client-signature', label: 'Client signature', targetTab: 'overview' } as const;
  const execution = input.conforme;
  if (!execution) return { ...item, detail: 'After you send the conforme', status: 'later' };
  if (execution.status === 'completed') return { ...item, detail: 'Signed', status: 'done' };
  const waitingDays = daysBetween(dateKey(execution.createdAt), input.todayKey);
  const reminder = input.lastConformeReminderAt ? `last reminder ${day(input.lastConformeReminderAt)}` : 'no reminder yet';
  return { ...item, detail: `Waiting ${countNoun(waitingDays, 'day')} · ${reminder}`, status: waitingDays >= 5 ? 'late' : 'waiting' };
}

function conformeSentItem(execution: StageChecklistInputs['conforme']): Item {
  if (execution) return { key: 'conforme-sent', label: 'Conforme signed and sent', detail: `Sent ${day(execution.createdAt)}`, status: 'done', targetTab: 'overview' };
  return { key: 'conforme-sent', label: 'Conforme', detail: 'Prepare it from the approved proposal, sign it and send it', status: 'todo', targetTab: 'overview' };
}

function downpaymentItem(input: StageChecklistInputs): Item {
  const sent = input.billingStatementsCount > 0;
  return { key: 'downpayment', label: 'Downpayment statement', detail: sent ? 'Sent to the client' : 'Goes out automatically when the client signs', status: sent ? 'done' : 'later', targetTab: 'billing' };
}

function conforme(input: StageChecklistInputs): Item[] {
  return [
    { key: 'proposal-approved', label: 'Proposal approved', detail: input.proposalApprovedAt ? `Approved ${day(input.proposalApprovedAt)}` : 'Approved', status: 'done', targetTab: 'briefing' },
    conformeSentItem(input.conforme),
    clientSignatureItem(input),
    downpaymentItem(input),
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

/** Suppliers booked: none yet, all requests settled, or some still open. */
function suppliersItem(input: StageChecklistInputs): Item {
  const item = { key: 'suppliers', label: 'Suppliers booked', targetTab: 'suppliers' } as const;
  const booked = input.selectedSupplierCount;
  const open = input.openQuoteRequestsCount;
  if (booked === 0 && open === 0) return { ...item, detail: 'No suppliers yet', status: 'todo' };
  const detail = `${countNoun(booked, 'supplier')} booked${open ? ` · ${countNoun(open, 'request')} open` : ''}`;
  return { ...item, detail, status: booked > 0 && open === 0 ? 'done' : 'waiting' };
}

function coordinatorsItem(input: StageChecklistInputs): Item {
  const item = { key: 'coordinators', label: 'Coordinators', targetTab: 'coordinators' } as const;
  if (input.coordinatorAssignmentsCount === 0) return { ...item, detail: 'Nobody assigned yet', status: 'todo' };
  if (input.pendingCoordinatorCount > 0) return { ...item, detail: `${countNoun(input.pendingCoordinatorCount, 'assignment')} not confirmed yet`, status: 'waiting' };
  return { ...item, detail: `${countNoun(input.coordinatorAssignmentsCount, 'coordinator')} confirmed`, status: 'done' };
}

function floorplanItem(input: StageChecklistInputs): Item {
  const item = { key: 'floorplan', label: 'Official floor plan', targetTab: 'floorplans' } as const;
  if (input.approvedFloorplan) return { ...item, detail: 'Approved', status: 'done' };
  return { ...item, detail: input.floorPlanDraftsCount > 0 ? `${countNoun(input.floorPlanDraftsCount, 'draft')}, none approved` : 'Not started', status: 'todo' };
}

/** A planning step that is done once it has anything in it. */
function countedItem(key: string, label: string, targetTab: string, count: number, done: string, empty: string): Item {
  return { key, label, detail: count > 0 ? done : empty, status: count > 0 ? 'done' : 'todo', targetTab };
}

function prePlanning(input: StageChecklistInputs): Item[] {
  return [
    money(input),
    suppliersItem(input),
    coordinatorsItem(input),
    floorplanItem(input),
    countedItem('run-sheet', 'Run sheet', 'live-ops', input.runSheetSegmentsCount, `${countNoun(input.runSheetSegmentsCount, 'segment')} planned`, 'Not started'),
    countedItem('guest-roster', 'Guest list', 'registration', input.guestRosterCount, `${countNoun(input.guestRosterCount, 'guest')} on the roster`, 'Not imported yet'),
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
