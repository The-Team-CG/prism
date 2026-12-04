import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { SUPPLIER_PROBLEM_NOTE_KEY_PREFIX, type SupplierIncidentKind } from '@prism/types';
import type { AiPracticesReadModel, RepeatSupplierProblem } from '../../contracts/ports/ai-practices-read-model.port';

const PENDING = 'pending_human_approval';
const MAX_PENDING_SCANNED = 200;
const MAX_NOTES_PER_SUPPLIER = 50;
const LATE_PREFIX = 'supplier-ingress-late-note:';
const NO_SHOW_PREFIX = 'supplier-no-show-note:';

const INCIDENT_KEY_PREFIXES: Array<[string, SupplierIncidentKind]> = [
  [LATE_PREFIX, 'late'],
  [NO_SHOW_PREFIX, 'no_show'],
  ['supplier-withdraw-note:', 'withdrew'],
  ['supplier-contract-mismatch-note:', 'contract_mismatch'],
];

export type SupplierNoteRow = { id: string; supplierId: string; eventId: string | null; idempotencyKey: string | null; createdAt: Date };

function incidentKind(key: string | null): SupplierIncidentKind {
  return INCIDENT_KEY_PREFIXES.find(([prefix]) => key?.startsWith(prefix))?.[1] ?? 'pmcm_note';
}

const isProblemNote = (note: SupplierNoteRow) => note.idempotencyKey?.startsWith(SUPPLIER_PROBLEM_NOTE_KEY_PREFIX) ?? false;
const bookingAfter = (key: string | null, prefix: string) => (key?.startsWith(prefix) ? key.slice(prefix.length) : null);

export function openSupplierIncidents(notes: readonly SupplierNoteRow[]): SupplierNoteRow[] {
  const lastReview = Math.max(0, ...notes.filter(isProblemNote).map((note) => note.createdAt.getTime()));
  const open = notes.filter((note) => !isProblemNote(note) && note.createdAt.getTime() > lastReview);
  const noShowBookings = new Set(open.flatMap((note) => bookingAfter(note.idempotencyKey, NO_SHOW_PREFIX) ?? []));
  return open
    .filter((note) => !noShowBookings.has(bookingAfter(note.idempotencyKey, LATE_PREFIX) ?? ''))
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id));
}

@Injectable()
export class AiPracticesReadModelsService implements AiPracticesReadModel {
  constructor(private readonly prisma: PrismaService) {}

  async findRepeatSupplierProblems(input: { since: Date; now: Date; threshold: number; limit: number; pendingFeature: string }): Promise<RepeatSupplierProblem[]> {
    const groups = await this.prisma.opsSupplierReliabilityNote.groupBy({
      by: ['supplierId'],
      where: { createdAt: { gte: input.since }, OR: [{ idempotencyKey: null }, { NOT: { idempotencyKey: { startsWith: SUPPLIER_PROBLEM_NOTE_KEY_PREFIX } } }] },
      having: { id: { _count: { gte: input.threshold } } },
      orderBy: { supplierId: 'asc' },
      take: input.limit,
    });
    if (groups.length === 0) return [];
    const supplierIds = groups.map((group) => group.supplierId);
    const [notes, suppliers, pending] = await Promise.all([
      this.prisma.opsSupplierReliabilityNote.findMany({
        where: { supplierId: { in: supplierIds }, createdAt: { gte: input.since } },
        select: { id: true, supplierId: true, eventId: true, idempotencyKey: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: supplierIds.length * MAX_NOTES_PER_SUPPLIER,
      }),
      this.prisma.opsSupplier.findMany({ where: { id: { in: supplierIds } }, select: { id: true, name: true, category: { select: { name: true } } } }),
      this.prisma.opsAiApprovalRecord.findMany({
        where: { featureName: input.pendingFeature, status: PENDING, expiresAt: { gt: input.now } },
        select: { reviewPayload: true },
        take: MAX_PENDING_SCANNED,
      }),
    ]);
    const waiting = new Set(pending.flatMap((record) => {
      const payload = record.reviewPayload as Record<string, unknown> | null;
      return typeof payload?.supplierId === 'string' ? [payload.supplierId] : [];
    }));
    const eventIds = [...new Set(notes.flatMap((note) => (note.eventId ? [note.eventId] : [])))];
    const events = eventIds.length
      ? await this.prisma.opsEvent.findMany({ where: { id: { in: eventIds } }, select: { id: true, eventName: true } })
      : [];
    const eventNames = new Map(events.map((event) => [event.id, event.eventName]));
    return suppliers.flatMap((supplier) => {
      if (waiting.has(supplier.id)) return [];
      const incidents = openSupplierIncidents(notes.filter((note) => note.supplierId === supplier.id));
      if (incidents.length < input.threshold) return [];
      return [{
        supplierId: supplier.id,
        supplierName: supplier.name,
        category: supplier.category.name,
        count: incidents.length,
        latestNoteId: incidents[0].id,
        incidents: incidents.map((note) => ({ kind: incidentKind(note.idempotencyKey), eventName: note.eventId ? eventNames.get(note.eventId) ?? null : null, at: note.createdAt.toISOString() })),
      }];
    });
  }
}
