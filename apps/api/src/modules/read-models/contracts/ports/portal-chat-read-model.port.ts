import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';

export const PORTAL_CHAT_READ_MODEL = Symbol('PORTAL_CHAT_READ_MODEL');

export type PortalChatInquiryRow = { id: string; eventName: string; eventType: string; eventDate: Date; sentAt: Date; state: 'waiting' | 'not_accepted'; waitingForClient: boolean };

export type PortalChatEventRow = {
  id: string;
  eventName: string;
  eventType: string;
  eventDate: Date;
  stage: string;
  portal: 'limited' | 'unlocked';
  proposalStatus: string;
  conformeSigned: boolean;
  floorPlanStatus: string;
  confirmedSuppliers: number;
};

export type PortalChatPaymentRow = { id: string; eventId: string; eventName: string; eventDate: Date | null; label: string; amount: number; remainingBalance: number; dueDate: Date; status: string };

export type PortalChatSupplierRequestRow = {
  id: string;
  eventName: string;
  eventType: string;
  eventDate: Date;
  category: string;
  status: string;
  quoteDueAt: Date | null;
  assignmentStatus: string;
  readinessStatus: string;
  contractStatus: string | null;
  eventDayStatus: string;
  ingressAt: Date | null;
  egressAt: Date | null;
};

export type PortalChatGuestEvent = {
  eventName: string;
  eventDate: Date;
  venue: string | null;
  startTime: string | null;
  segments: Array<{ id: string; title: string; startsAt: Date; endsAt: Date; location: string; status: string }>;
};

export interface PortalChatReadModel {
  clientInquiries(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatInquiryRow[]>;
  clientEvents(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatEventRow[]>;
  clientPayments(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatPaymentRow[]>;
  supplierRequests(actor: ResolvedEventOpsActor, limit: number): Promise<PortalChatSupplierRequestRow[]>;
  guestEvent(accessCode: string, now: Date): Promise<PortalChatGuestEvent | null>;
}
