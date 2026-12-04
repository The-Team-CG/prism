import {
  PRISM_CHAT_LIMITS,
  PRISM_CHAT_MEASURES,
  PRISM_CHAT_ONSITE_MEASURES,
  PRISM_CHAT_ONSITE_PACKS,
  PRISM_CHAT_PACKS,
  type PrismChatAction,
  type PrismChatBlock,
  type PrismChatMeasure,
  type PrismChatMode,
  type PrismChatPack,
  type PrismChatRow,
} from '@prism/types';
import type {
  PrismChatComplianceRow,
  PrismChatCounts,
  PrismChatEventFacts,
  PrismChatGuestCounts,
  PrismChatPaymentRow,
  PrismChatProblemRow,
  PrismChatSupplierRow,
  PrismChatTaskRow,
} from '@prism/contexts/read-models';
import { redactString } from '../gateway/pii-redaction';

const HOUR_MS = 3_600_000;
const MANILA = 'Asia/Manila';

export type PrismChatAsker = 'pmcm' | 'coordinator';

export type PrismChatScope = {
  mode: PrismChatMode;
  packs: readonly PrismChatPack[];
  measures: readonly PrismChatMeasure[];
  actions: readonly PrismChatAction[];
};

export type PrismChatRecord =
  | { pack: 'suppliers'; row: PrismChatRow; supplier: PrismChatSupplierRow }
  | { pack: Exclude<PrismChatPack, 'suppliers' | 'overview' | 'guests'>; row: PrismChatRow };

export type PrismChatPackResult = { model: unknown; records: Array<[ref: string, record: PrismChatRecord]> };

const manilaDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: MANILA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const manilaClock = (date: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: MANILA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
const spokenTime = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: MANILA });
const spokenDate = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: MANILA });
const pesos = (amount: number) => `₱${Math.round(amount).toLocaleString('en-US')}`;
const words = (value: string) => value.replace(/_/g, ' ').replace(/^./, (first) => first.toUpperCase());

export function eventDayStart(eventDate: Date): Date {
  return new Date(`${manilaDay(eventDate)}T00:00:00+08:00`);
}

export function isOnsiteWindow(eventDate: Date, now: Date): boolean {
  const start = eventDayStart(eventDate).getTime();
  const margin = PRISM_CHAT_LIMITS.onsiteWindowHours * HOUR_MS;
  return now.getTime() >= start - margin && now.getTime() <= start + 24 * HOUR_MS + margin;
}

export function hoursUntilEvent(eventDate: Date, now: Date): number {
  return Math.round((eventDayStart(eventDate).getTime() - now.getTime()) / HOUR_MS);
}

export function chatScope(asker: PrismChatAsker, onsite: boolean, canAct: boolean): PrismChatScope | null {
  if (asker === 'coordinator') {
    if (!onsite) return null;
    return { mode: 'onsite', packs: PRISM_CHAT_ONSITE_PACKS, measures: PRISM_CHAT_ONSITE_MEASURES, actions: canAct ? ['handle_late_supplier'] : [] };
  }
  const actions: PrismChatAction[] = canAct ? ['remind_supplier_to_quote', ...(onsite ? ['handle_late_supplier' as const] : [])] : [];
  return { mode: onsite ? 'onsite' : 'planning', packs: PRISM_CHAT_PACKS, measures: PRISM_CHAT_MEASURES, actions };
}

const ARRIVAL_WORDS: Record<string, string> = {
  not_started: 'not here yet',
  late: 'late, not here yet',
  arrived: 'here',
  set_up_ready: 'set up',
  done_leaving: 'packed up',
};

function supplierState(supplier: PrismChatSupplierRow) {
  if (supplier.awaitingQuote) return 'waiting_for_quote';
  if (supplier.booked) return 'booked';
  return supplier.status;
}

function supplierDetail(supplier: PrismChatSupplierRow, mode: PrismChatMode, now: Date) {
  if (supplier.booked && mode === 'onsite') {
    const arrival = supplier.ingressAt ? `, due ${spokenTime(supplier.ingressAt)}` : '';
    return `${supplier.category} · ${ARRIVAL_WORDS[supplier.eventDayStatus] ?? words(supplier.eventDayStatus)}${arrival}`;
  }
  if (supplier.awaitingQuote) {
    const due = supplier.quoteDueAt ? `, ${supplier.quoteDueAt < now ? 'was due' : 'due'} ${spokenDate(supplier.quoteDueAt)}` : '';
    return `${supplier.category} · waiting for their quote${due}`;
  }
  return `${supplier.category} · ${supplier.booked ? 'booked' : words(supplier.status).toLowerCase()}`;
}

function supplierFlagged(supplier: PrismChatSupplierRow, mode: PrismChatMode, now: Date) {
  if (mode === 'onsite' && supplier.booked) return supplier.eventDayStatus === 'late';
  return supplier.awaitingQuote && supplier.quoteDueAt !== null && supplier.quoteDueAt < now;
}

export function suppliersPack(rows: PrismChatSupplierRow[], mode: PrismChatMode, now: Date): PrismChatPackResult {
  const visible = mode === 'onsite' ? rows.filter((row) => row.booked) : rows;
  const records = visible.map((supplier, index): [string, PrismChatRecord] => [`s${index + 1}`, {
    pack: 'suppliers',
    supplier,
    row: { id: supplier.id, title: supplier.supplierName, detail: supplierDetail(supplier, mode, now), flagged: supplierFlagged(supplier, mode, now) },
  }]);
  const model = visible.map((supplier, index) => ({
    ref: `s${index + 1}`,
    category: supplier.category,
    state: supplierState(supplier),
    ...(supplier.quoteDueAt && supplier.awaitingQuote ? { quoteDue: manilaDay(supplier.quoteDueAt), quoteOverdue: supplier.quoteDueAt < now } : {}),
    ...(mode === 'onsite' && supplier.booked
      ? { arrival: supplier.eventDayStatus, late: supplier.eventDayStatus === 'late', ...(supplier.ingressAt ? { dueAt: manilaClock(supplier.ingressAt) } : {}) }
      : {}),
  }));
  return { model: { now: manilaClock(now), suppliers: model }, records };
}

export function tasksPack(rows: PrismChatTaskRow[], now: Date): PrismChatPackResult {
  const records = rows.map((task, index): [string, PrismChatRecord] => [`t${index + 1}`, {
    pack: 'tasks',
    row: {
      id: task.id,
      title: task.title,
      detail: `${task.assignedRole}${task.dueAt ? ` · due ${spokenTime(task.dueAt)}` : ''}`,
      flagged: Boolean(task.dueAt && task.dueAt < now),
    },
  }]);
  const model = rows.map((task, index) => ({
    ref: `t${index + 1}`,
    title: redactString(task.title.slice(0, 200)),
    priority: task.priority,
    role: task.assignedRole.slice(0, 80),
    ...(task.dueAt ? { dueDay: manilaDay(task.dueAt), dueAt: manilaClock(task.dueAt), overdue: task.dueAt < now } : {}),
  }));
  return { model: { now: manilaClock(now), openTasks: model }, records };
}

export function problemsPack(rows: PrismChatProblemRow[], now: Date): PrismChatPackResult {
  const records = rows.map((problem, index): [string, PrismChatRecord] => {
    const late = Boolean(problem.slaDueAt && problem.slaDueAt < now);
    const target = problem.slaDueAt ? ` · ${late ? 'past its target time of' : 'fix by'} ${spokenTime(problem.slaDueAt)}` : '';
    return [`p${index + 1}`, { pack: 'problems', row: { id: problem.id, title: problem.title, detail: `${words(problem.severity)}${target}`, flagged: late } }];
  });
  const model = rows.map((problem, index) => ({
    ref: `p${index + 1}`,
    title: redactString(problem.title.slice(0, 200)),
    severity: problem.severity,
    status: problem.status,
    ...(problem.slaDueAt ? { fixBy: manilaClock(problem.slaDueAt), pastTarget: problem.slaDueAt < now } : {}),
  }));
  return { model: { now: manilaClock(now), openUrgentProblems: model }, records };
}

export function paymentsPack(rows: PrismChatPaymentRow[], now: Date): PrismChatPackResult {
  const records = rows.map((payment, index): [string, PrismChatRecord] => [`m${index + 1}`, {
    pack: 'payments',
    row: {
      id: payment.id,
      title: payment.label,
      detail: `${pesos(payment.remainingBalance)} left · ${payment.dueDate < now ? 'was due' : 'due'} ${spokenDate(payment.dueDate)}`,
      flagged: payment.dueDate < now,
    },
  }]);
  const model = rows.map((payment, index) => ({
    ref: `m${index + 1}`,
    label: redactString(payment.label.slice(0, 120)),
    amountLeft: payment.remainingBalance,
    due: manilaDay(payment.dueDate),
    overdue: payment.dueDate < now,
  }));
  return { model: { today: manilaDay(now), unpaidMilestones: model }, records };
}

export function compliancePack(rows: PrismChatComplianceRow[]): PrismChatPackResult {
  const records = rows.map((check, index): [string, PrismChatRecord] => [`c${index + 1}`, {
    pack: 'compliance',
    row: { id: check.id, title: check.title, detail: `${words(check.severity)} · ${words(check.phase).toLowerCase()}`, flagged: check.severity === 'must_fix' },
  }]);
  const model = rows.map((check, index) => ({ ref: `c${index + 1}`, title: redactString(check.title.slice(0, 200)), severity: check.severity, phase: check.phase }));
  return { model: { openComplianceItems: model }, records };
}

export function overviewPack(event: PrismChatEventFacts, counts: PrismChatCounts, scope: PrismChatScope, now: Date): PrismChatPackResult {
  const planning = scope.packs.includes('payments');
  return {
    model: {
      eventType: event.eventType,
      phase: event.phase,
      eventDay: manilaDay(event.eventDate),
      today: manilaDay(now),
      now: manilaClock(now),
      ...(event.guestCount ? { expectedGuests: event.guestCount } : {}),
      suppliers: { requested: counts.suppliersRequested, booked: counts.suppliersBooked, arrived: counts.suppliersArrived },
      tasks: { open: counts.tasksOpen, done: counts.tasksDone },
      ...(planning ? {
        proposal: event.proposalStatus,
        floorPlan: event.floorPlanStatus,
        payments: { total: counts.paymentsTotal, received: counts.paymentsReceived },
      } : {}),
    },
    records: [],
  };
}

export function guestsPack(guests: PrismChatGuestCounts): PrismChatPackResult {
  return { model: { expected: guests.expected, checkedIn: guests.checkedIn, checkedInLastHour: guests.lastHour }, records: [] };
}

type ProgressBlock = Extract<PrismChatBlock, { kind: 'progress' }>;

const PROGRESS_MEASURES: Record<PrismChatMeasure, { label: string; unit: ProgressBlock['unit']; read: (counts: PrismChatCounts, guests: PrismChatGuestCounts) => { done: number; total: number } }> = {
  suppliers_confirmed: { label: 'Suppliers booked', unit: 'count', read: (counts) => ({ done: counts.suppliersBooked, total: counts.suppliersRequested }) },
  suppliers_arrived: { label: 'Suppliers here', unit: 'count', read: (counts) => ({ done: counts.suppliersArrived, total: counts.suppliersBooked }) },
  tasks_done: { label: 'Tasks done', unit: 'count', read: (counts) => ({ done: counts.tasksDone, total: counts.tasksOpen + counts.tasksDone }) },
  guests_checked_in: { label: 'Guests checked in', unit: 'count', read: (_counts, guests) => ({ done: guests.checkedIn, total: guests.expected ?? 0 }) },
  payments_received: { label: 'Payments received', unit: 'peso', read: (counts) => ({ done: counts.paymentsReceived, total: counts.paymentsTotal }) },
};

export function progressBlock(measure: PrismChatMeasure, counts: PrismChatCounts, guests: PrismChatGuestCounts): ProgressBlock | null {
  const { label, unit, read } = PROGRESS_MEASURES[measure];
  const { done, total } = read(counts, guests);
  return total ? { kind: 'progress', label, done, total, unit } : null;
}
