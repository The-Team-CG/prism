export const PRISM_CHAT_READ_MODEL = Symbol('PRISM_CHAT_READ_MODEL');

export type PrismChatEventFacts = {
  id: string;
  eventName: string;
  eventType: string;
  eventDate: Date;
  phase: string;
  archived: boolean;
  guestCount: number | null;
  proposalStatus: string;
  floorPlanStatus: string;
  coordinatorIds: string[];
};

export type PrismChatSupplierRow = {
  id: string;
  supplierName: string;
  category: string;
  status: string;
  booked: boolean;
  awaitingQuote: boolean;
  eventDayStatus: string;
  ingressAt: Date | null;
  quoteDueAt: Date | null;
};

export type PrismChatTaskRow = { id: string; title: string; priority: string; assignedRole: string; dueAt: Date | null };
export type PrismChatProblemRow = { id: string; title: string; severity: string; status: string; slaDueAt: Date | null };
export type PrismChatPaymentRow = { id: string; label: string; amount: number; remainingBalance: number; dueDate: Date };
export type PrismChatComplianceRow = { id: string; title: string; severity: string; phase: string };
export type PrismChatGuestCounts = { expected: number | null; checkedIn: number; lastHour: number };
export type PrismChatCounts = {
  suppliersRequested: number;
  suppliersBooked: number;
  suppliersArrived: number;
  tasksOpen: number;
  tasksDone: number;
  paymentsTotal: number;
  paymentsReceived: number;
};

export interface PrismChatReadModel {
  findEvent(eventId: string): Promise<PrismChatEventFacts | null>;
  findSuppliers(eventId: string, limit: number): Promise<PrismChatSupplierRow[]>;
  findOpenTasks(eventId: string, limit: number): Promise<PrismChatTaskRow[]>;
  findOpenProblems(eventId: string, limit: number): Promise<PrismChatProblemRow[]>;
  findUnpaidPayments(eventId: string, limit: number): Promise<PrismChatPaymentRow[]>;
  findOpenCompliance(eventId: string, limit: number): Promise<PrismChatComplianceRow[]>;
  findGuests(eventId: string, now: Date): Promise<PrismChatGuestCounts>;
  findCounts(eventId: string): Promise<PrismChatCounts>;
}
