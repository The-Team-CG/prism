import type { PrismDecisionLogKind } from "../schemas/read-model-inputs.js";

export interface PrismDecisionLogActor {
  name: string | null;
  role: string | null;
}

export interface PrismDecisionLogSourceRef {
  type: string;
  id: string;
}

export interface PrismDecisionLogEntry {
  id: string;
  kind: PrismDecisionLogKind;
  decision: string;
  subject: string;
  reason: string | null;
  actor: PrismDecisionLogActor;
  decidedAt: string;
  sourceRef: PrismDecisionLogSourceRef;
}

export interface PrismDecisionLog {
  eventId: string;
  generatedAt: string;
  kind: PrismDecisionLogKind | null;
  page: { index: number; size: number; total: number; hasMore: boolean };
  kindCounts: Record<PrismDecisionLogKind, number>;
  entries: PrismDecisionLogEntry[];
}
