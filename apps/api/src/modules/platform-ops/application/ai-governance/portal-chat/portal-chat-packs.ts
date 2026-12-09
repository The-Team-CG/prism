import type { PrismChatRow } from '@prism/types';
import type {
  PortalChatEventRow,
  PortalChatGuestEvent,
  PortalChatInquiryRow,
  PortalChatPaymentRow,
  PortalChatSupplierRequestRow,
} from '@prism/contexts/read-models';
import { redactString } from '../gateway/pii-redaction';

const MANILA = 'Asia/Manila';
const DAY_MS = 86_400_000;

export type PortalChatPackResult = { model: unknown; rows: Array<[ref: string, row: PrismChatRow]> };

export const manilaDay = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: MANILA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
const manilaClock = (date: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: MANILA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
const spokenDate = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: MANILA });
const spokenTime = (date: Date) => date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: MANILA });
const pesos = (amount: number) => `₱${Math.round(amount).toLocaleString('en-US')}`;
const words = (value: string) => value.replace(/_/g, ' ').toLowerCase();
const daysUntil = (date: Date, now: Date) => Math.round((Date.parse(`${manilaDay(date)}T00:00:00+08:00`) - Date.parse(`${manilaDay(now)}T00:00:00+08:00`)) / DAY_MS);
const short = (text: string, max: number) => redactString(text.slice(0, max));

function refRows<T>(prefix: string, items: readonly T[], row: (item: T) => Omit<PrismChatRow, 'id'> & { id: string }): Array<[string, PrismChatRow]> {
  return items.map((item, index) => [`${prefix}${index + 1}`, row(item)]);
}

export function inquiriesPack(rows: PortalChatInquiryRow[]): PortalChatPackResult {
  const detail = (inquiry: PortalChatInquiryRow) => {
    if (inquiry.state === 'not_accepted') return 'PMCM could not take this event';
    if (inquiry.waitingForClient) return 'PMCM asked you for more details';
    return `Sent ${spokenDate(inquiry.sentAt)} · PMCM is reviewing it`;
  };
  return {
    model: {
      inquiriesNotYetEvents: rows.map((inquiry, index) => ({
        ref: `i${index + 1}`,
        eventType: inquiry.eventType,
        eventDay: manilaDay(inquiry.eventDate),
        sentOn: manilaDay(inquiry.sentAt),
        state: inquiry.state,
        pmcmAskedForDetails: inquiry.waitingForClient,
      })),
    },
    rows: refRows('i', rows, (inquiry) => ({ id: inquiry.id, title: inquiry.eventName, detail: detail(inquiry), flagged: inquiry.waitingForClient })),
  };
}

export function eventsPack(rows: PortalChatEventRow[], now: Date): PortalChatPackResult {
  return {
    model: {
      events: rows.map((event, index) => ({
        ref: `e${index + 1}`,
        eventType: event.eventType,
        eventDay: manilaDay(event.eventDate),
        daysUntil: daysUntil(event.eventDate, now),
        stage: event.stage,
        portal: event.portal === 'unlocked' ? 'full' : 'briefing_and_proposal_only',
        proposal: event.proposalStatus,
        conformeSigned: event.conformeSigned,
        floorPlan: event.floorPlanStatus,
        suppliersBooked: event.confirmedSuppliers,
      })),
    },
    rows: refRows('e', rows, (event) => ({ id: event.id, title: event.eventName, detail: `${spokenDate(event.eventDate)} · ${words(event.stage)}`, flagged: false })),
  };
}

export function paymentsPack(rows: PortalChatPaymentRow[], now: Date): PortalChatPackResult {
  const paid = (payment: PortalChatPaymentRow) => payment.status === 'paid' || payment.remainingBalance <= 0;
  const overdue = (payment: PortalChatPaymentRow) => !paid(payment) && payment.dueDate < now;
  return {
    model: {
      payments: rows.map((payment, index) => ({
        ref: `m${index + 1}`,
        label: short(payment.label, 120),
        ...(payment.eventDate ? { eventDay: manilaDay(payment.eventDate) } : {}),
        amount: payment.amount,
        amountLeft: Math.max(0, payment.remainingBalance),
        due: manilaDay(payment.dueDate),
        paid: paid(payment),
        overdue: overdue(payment),
      })),
    },
    rows: refRows('m', rows, (payment) => ({
      id: payment.id,
      title: `${payment.label} · ${payment.eventName}`,
      detail: paid(payment) ? `${pesos(payment.amount)} · paid` : `${pesos(payment.remainingBalance)} left · ${overdue(payment) ? 'was due' : 'due'} ${spokenDate(payment.dueDate)}`,
      flagged: overdue(payment),
    })),
  };
}

const BOOKED = 'selected';

export function quoteRequestsPack(rows: PortalChatSupplierRequestRow[], now: Date): PortalChatPackResult {
  const open = rows.filter((request) => request.status !== BOOKED);
  const late = (request: PortalChatSupplierRequestRow) => request.status === 'open' && request.quoteDueAt !== null && request.quoteDueAt < now;
  return {
    model: {
      quoteRequests: open.map((request, index) => ({
        ref: `q${index + 1}`,
        category: request.category,
        eventType: request.eventType,
        eventDay: manilaDay(request.eventDate),
        state: request.status,
        ...(request.quoteDueAt ? { quoteDue: manilaDay(request.quoteDueAt), quoteDuePassed: request.quoteDueAt < now } : {}),
      })),
    },
    rows: refRows('q', open, (request) => ({
      id: request.id,
      title: `${request.category} · ${request.eventName}`,
      detail: `${words(request.status)}${request.quoteDueAt ? ` · quote due ${spokenDate(request.quoteDueAt)}` : ''}`,
      flagged: late(request),
    })),
  };
}

export function bookingsPack(rows: PortalChatSupplierRequestRow[], now: Date): PortalChatPackResult {
  const booked = rows.filter((request) => request.status === BOOKED);
  const needsContract = (request: PortalChatSupplierRequestRow) => request.contractStatus === null || request.contractStatus === 'changes_requested';
  return {
    model: {
      bookings: booked.map((request, index) => ({
        ref: `b${index + 1}`,
        category: request.category,
        eventType: request.eventType,
        eventDay: manilaDay(request.eventDate),
        daysUntil: daysUntil(request.eventDate, now),
        assignment: request.assignmentStatus,
        readiness: request.readinessStatus,
        contract: request.contractStatus ?? 'not_uploaded',
        eventDayStatus: request.eventDayStatus,
        ...(request.ingressAt ? { arriveDay: manilaDay(request.ingressAt), arriveAt: manilaClock(request.ingressAt) } : {}),
        ...(request.egressAt ? { packUpDay: manilaDay(request.egressAt), packUpAt: manilaClock(request.egressAt) } : {}),
      })),
    },
    rows: refRows('b', booked, (request) => ({
      id: request.id,
      title: `${request.category} · ${request.eventName}`,
      detail: `${spokenDate(request.eventDate)}${request.ingressAt ? ` · arrive ${spokenTime(request.ingressAt)}` : ''}${needsContract(request) ? ' · contract needed' : ''}`,
      flagged: needsContract(request),
    })),
  };
}

export function eventInfoPack(event: PortalChatGuestEvent, now: Date): PortalChatPackResult {
  return {
    model: {
      eventDay: manilaDay(event.eventDate),
      daysUntil: daysUntil(event.eventDate, now),
      ...(event.startTime ? { startTime: short(event.startTime, 40) } : {}),
      ...(event.venue ? { venue: short(event.venue, 160) } : {}),
      now: manilaClock(now),
    },
    rows: [],
  };
}

export function programmePack(event: PortalChatGuestEvent, now: Date): PortalChatPackResult {
  return {
    model: {
      now: manilaClock(now),
      today: manilaDay(now),
      programme: event.segments.map((segment, index) => ({
        ref: `g${index + 1}`,
        title: short(segment.title, 120),
        day: manilaDay(segment.startsAt),
        starts: manilaClock(segment.startsAt),
        ends: manilaClock(segment.endsAt),
        ...(segment.location ? { location: short(segment.location, 120) } : {}),
        status: segment.status,
      })),
    },
    rows: refRows('g', event.segments, (segment) => ({
      id: segment.id,
      title: segment.title,
      detail: `${spokenTime(segment.startsAt)}–${spokenTime(segment.endsAt)}${segment.location ? ` · ${segment.location}` : ''}`,
      flagged: false,
    })),
  };
}
