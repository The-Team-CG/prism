/**
 * Rules for a file PMCM asks someone to send: when it is due relative to the event, who has to hear about it, and
 * what the notices say. PMCM works in Philippine calendar days.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** A reminder goes out this many days before a required file is due. */
export const FILE_REQUEST_DUE_SOON_DAYS = 3;

/** "Dec 10, 2026": a day as PMCM and its clients read it. */
export function fileRequestDay(value: Date | string): string {
  const instant = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+08:00`) : new Date(value);
  return new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' }).format(instant);
}

/**
 * The end of the Philippine day `offsetDays` before the event. An event date is stored as its day at UTC midnight,
 * so its calendar day is the date part.
 */
export function dueAtBeforeEvent(eventDate: Date, offsetDays: number): Date {
  const eventDay = Date.UTC(eventDate.getUTCFullYear(), eventDate.getUTCMonth(), eventDate.getUTCDate());
  const dueDay = new Date(eventDay - offsetDays * DAY_MS).toISOString().slice(0, 10);
  return new Date(`${dueDay}T23:59:59.000+08:00`);
}

function manilaDayNumber(value: Date): number {
  const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
  return Date.parse(`${key}T00:00:00Z`) / DAY_MS;
}

/** Due today or within the next few Philippine days, and not yet past due. */
export function isFileRequestDueSoon(dueDate: string | undefined, now: Date): boolean {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  if (due.getTime() < now.getTime()) return false;
  return manilaDayNumber(due) - manilaDayNumber(now) <= FILE_REQUEST_DUE_SOON_DAYS;
}

/** Someone a request is sent to: the client or coordinators by role, a supplier at its own contact. */
export type FileRequestRecipient = { key: string; address: string; name: string };

/** A booked supplier and where to reach it. */
export type FileRequestSupplier = { supplierId: string; supplierName: string; email: string | null };

/**
 * Who has to send the file. A supplier request goes to every booked supplier, or only to the ones PMCM picked; a
 * supplier with no contact email cannot be told and is left out until it has one.
 */
export function fileRequestRecipients(
  request: { ownerRole: string; targetSupplierIds: string[] },
  suppliers: FileRequestSupplier[],
): FileRequestRecipient[] {
  if (request.ownerRole === 'client') return [{ key: 'client', address: 'Client', name: 'the client' }];
  if (request.ownerRole === 'coordinator') return [{ key: 'coordinator', address: 'Coordinator', name: 'the coordinator' }];
  if (request.ownerRole !== 'supplier') return [];
  return suppliers
    .filter((supplier) => request.targetSupplierIds.length === 0 || request.targetSupplierIds.includes(supplier.supplierId))
    .flatMap((supplier) => (supplier.email ? [{ key: `supplier:${supplier.supplierId}`, address: supplier.email, name: supplier.supplierName }] : []));
}

const quoted = (label: string) => `"${label}"`;

function listOf(labels: string[]) {
  const names = labels.map(quoted);
  return names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The notice telling someone PMCM needs files from them, one message for everything new. */
export function fileRequestAnnouncement(eventName: string, requests: Array<{ label: string; dueAt: Date | null }>): string {
  if (requests.length === 1) {
    const [request] = requests;
    const due = request!.dueAt ? `, due ${fileRequestDay(request!.dueAt)}` : '';
    return `PMCM needs ${quoted(request!.label)} for ${eventName}${due}. Send it from your Files page.`;
  }
  return `PMCM needs ${requests.length} files for ${eventName}: ${listOf(requests.map((request) => request.label))}. Send them from your Files page.`;
}

/** PMCM's reminder to someone who has not sent a file yet. */
export function fileRequestNudge(eventName: string, label: string, dueDate: string | undefined): string {
  const due = dueDate ? `, due ${fileRequestDay(dueDate)}` : '';
  return `PMCM is waiting for ${quoted(label)} for ${eventName}${due}. Send it from your Files page.`;
}
