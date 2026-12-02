import type { ResolvedEventOpsActor } from './services/event-access-policy.service';

export type EventScopeFacts = {
  id: string;
  coordinatorAssignments: ReadonlyArray<{
    coordinatorId: string | null;
    coordinator: { userId: string | null; email: string | null } | null;
  }>;
  supplierQuoteRequests: ReadonlyArray<{
    supplierId: string | null;
    status: string;
    supplier: { email: string | null } | null;
  }>;
};

function sameId(left: string | null | undefined, right: string | null | undefined) {
  return Boolean(left && right && left === right);
}

function sameEmail(left: string | null | undefined, right: string | null | undefined) {
  const email = left?.trim().toLowerCase();
  return Boolean(email && email === right?.trim().toLowerCase());
}

export function scopeActorToEvent(actor: ResolvedEventOpsActor, event: EventScopeFacts & { id: string }) {
  const coordinatorAssigned = actor.role === 'coordinator' && event.coordinatorAssignments.some((assignment) =>
    sameId(actor.coordinatorId, assignment.coordinatorId) ||
    sameId(actor.id, assignment.coordinator?.userId) ||
    sameEmail(actor.email, assignment.coordinator?.email),
  );
  const supplierMatches = actor.role === 'supplier'
    ? event.supplierQuoteRequests.filter((request) => sameId(actor.supplierId, request.supplierId) || sameEmail(actor.email, request.supplier?.email))
    : [];
  const supplierAssignment = supplierMatches[0];
  return {
    actor: actor.role === 'coordinator' ? { ...actor, eventId: coordinatorAssigned ? event.id : undefined }
      : actor.role === 'supplier' ? { ...actor, supplierId: supplierAssignment?.supplierId ?? undefined } : actor,
    scope: { supplierEventIds: supplierAssignment ? [event.id] : [] },
    supplierBookingSelected: supplierMatches.some((request) => request.status === 'selected'),
  };
}

export function resolveFileEventScope(actor: ResolvedEventOpsActor, event: EventScopeFacts & { id: string }) {
  const resolved = scopeActorToEvent(actor, event);
  return { actor: resolved.actor, scope: { supplierEventIds: resolved.supplierBookingSelected ? [event.id] : [] } };
}
