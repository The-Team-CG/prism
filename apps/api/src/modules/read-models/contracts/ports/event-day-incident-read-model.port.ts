export const EVENT_DAY_INCIDENT_READ_MODEL = Symbol('EVENT_DAY_INCIDENT_READ_MODEL');

export type LateSupplierBooking = {
  requestId: string;
  eventId: string;
  eventName: string;
  supplierName: string;
  category: string;
  ingressAt: Date;
  lateSince: Date;
  contactName: string;
  phone: string;
};

export type EventDayCoordinatorContact = { name: string; email: string };

export interface EventDayIncidentReadModel {
  findLateSupplierBookings(input: { lateSince: Date; missedBefore: Date; limit: number }): Promise<LateSupplierBooking[]>;
  findSupplierBookingStatus(requestId: string): Promise<{ eventDayStatus: string; eventDayStatusAt: Date | null } | null>;
  findEventCoordinatorContacts(eventId: string): Promise<EventDayCoordinatorContact[]>;
}
