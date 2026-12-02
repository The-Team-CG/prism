export interface PrismPmcmEventSummary {
  eventId: string;
  balanceDue: number;
  nextPaymentDue: string | null;
  overdueMilestones: number;
  unreadMessages: number;
}

export interface PrismPmcmClientActivity {
  eventId: string;
  lastActiveAt: string | null;
  unreadNotices: number;
}

export interface PrismPmcmEventSummaries {
  generatedAt: string;
  items: PrismPmcmEventSummary[];
}

export interface PrismPmcmFileSummary {
  eventId: string;
  total: number;
  open: number;
  overdue: number;
}

export interface PrismPmcmFileSummaries {
  generatedAt: string;
  items: PrismPmcmFileSummary[];
}

export type PrismPmcmCalendarItemKind =
  | "event"
  | "ocular_visit"
  | "quote_deadline"
  | "payment_due"
  | "supplier_arrival"
  | "supplier_departure"
  | "schedule_day";

export interface PrismPmcmCalendarItem {
  id: string;
  kind: PrismPmcmCalendarItemKind;
  eventId: string;
  eventName: string;
  date: string;
  startTime?: string;
  detail: string;
  label?: string;
  amount?: number;
  scheduleDayId?: string;
}

export interface PrismPmcmCalendar {
  generatedAt: string;
  from: string;
  to: string;
  items: PrismPmcmCalendarItem[];
}

export interface PrismPmcmClientEventFacts {
  eventId: string;
  billed: number;
  paid: number;
  closeoutRating: number | null;
  clientLastActiveAt: string | null;
}

export interface PrismPmcmClientFacts {
  generatedAt: string;
  items: PrismPmcmClientEventFacts[];
}

export interface PrismPmcmSupplierNextBooking {
  supplierId: string;
  eventId: string;
  eventName: string;
  eventDate: string;
}

export interface PrismPmcmSupplierNextBookings {
  generatedAt: string;
  items: PrismPmcmSupplierNextBooking[];
}
