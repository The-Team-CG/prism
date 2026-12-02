
const DAY_MS = 24 * 60 * 60 * 1000;

export const FILE_REQUEST_DUE_SOON_DAYS = 3;

export function fileRequestDay(value: Date | string): string {
  const instant = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+08:00`) : new Date(value);
  return new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' }).format(instant);
}

export function dueAtBeforeEvent(eventDate: Date, offsetDays: number): Date {
  const eventDay = Date.UTC(eventDate.getUTCFullYear(), eventDate.getUTCMonth(), eventDate.getUTCDate());
  const dueDay = new Date(eventDay - offsetDays * DAY_MS).toISOString().slice(0, 10);
  return new Date(`${dueDay}T23:59:59.000+08:00`);
}

function manilaDayNumber(value: Date): number {
  const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
  return Date.parse(`${key}T00:00:00Z`) / DAY_MS;
}

export function isFileRequestDueSoon(dueDate: string | undefined, now: Date): boolean {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  if (due.getTime() < now.getTime()) return false;
  return manilaDayNumber(due) - manilaDayNumber(now) <= FILE_REQUEST_DUE_SOON_DAYS;
}

export type FileRequestRecipient = { key: string; address: string; name: string };

export type FileRequestSupplier = { supplierId: string; supplierName: string; email: string | null };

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

export function fileRequestAnnouncement(eventName: string, requests: Array<{ label: string; dueAt: Date | null }>): string {
  if (requests.length === 1) {
    const [request] = requests;
    const due = request!.dueAt ? `, due ${fileRequestDay(request!.dueAt)}` : '';
    return `PMCM needs ${quoted(request!.label)} for ${eventName}${due}. Send it from your Files page.`;
  }
  return `PMCM needs ${requests.length} files for ${eventName}: ${listOf(requests.map((request) => request.label))}. Send them from your Files page.`;
}

export function fileRequestNudge(eventName: string, label: string, dueDate: string | undefined): string {
  const due = dueDate ? `, due ${fileRequestDay(dueDate)}` : '';
  return `PMCM is waiting for ${quoted(label)} for ${eventName}${due}. Send it from your Files page.`;
}
