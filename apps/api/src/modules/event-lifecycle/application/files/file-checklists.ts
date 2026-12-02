import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { writeAudit, type AuditWriter } from '@prism/kernel/access-control';
import { AuditActionType, AuditCategory, OpsUserRole } from '@prism/kernel/event-core';
import type { FileRequirementTemplateItemInput } from '@prism/types';
import { dueAtBeforeEvent } from '../../domain/file-request-rules';

type ChecklistActor = { id?: string | null; name: string; role: string; email?: string | null };

export function checklistEventType(value: string | null | undefined) {
  return (value ?? '').trim().toLocaleLowerCase('en-US');
}

export async function addChecklistRequests(
  tx: Prisma.TransactionClient,
  auditWriter: AuditWriter,
  event: { id: string; eventDate: Date },
  template: { id: string; eventType: string; requirements: unknown },
  actor: ChecklistActor,
): Promise<string[]> {
  const requirements = template.requirements as FileRequirementTemplateItemInput[];
  const existing = await tx.opsFileRequirement.findMany({ where: { eventId: event.id }, select: { key: true } });
  const existingKeys = new Set(existing.map(({ key }) => key));
  const created: string[] = [];
  // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: a file checklist is a short PMCM-configured list (at most 50 files).
  for (const requirement of requirements) {
    if (existingKeys.has(requirement.key)) continue;
    const offset = requirement.dueOffsetDays;
    const row = await tx.opsFileRequirement.create({ data: {
      id: `freq_${randomUUID()}`, eventId: event.id, key: requirement.key, label: requirement.label, ownerRole: requirement.ownerRole,
      visibleToRoles: requirement.visibleToRoles, required: requirement.required,
      dueAt: offset === undefined ? null : dueAtBeforeEvent(event.eventDate, offset), dueOffsetDays: offset ?? null,
      sourceWorkflow: 'custom', isCustom: true, notes: requirement.notes ?? null, instructions: requirement.instructions ?? null,
      fromChecklist: template.eventType, updatedBy: actor.id ?? actor.name,
    } });
    await writeAudit(auditWriter, event.id, actor.name, 'Applied event file requirement template', {
      actorRole: actor.role, actorEmail: actor.email ?? undefined, actionType: AuditActionType.Create, category: AuditCategory.Documents,
      affectedType: 'file_requirement', affectedId: row.id, affectedLabel: row.key,
      metadata: { key: row.key, revision: row.revision, isCustom: true, eventType: template.eventType, templateId: template.id },
    }, { prisma: tx, correlationId: `file-requirement-write:${row.id}:${row.revision}` });
    created.push(row.key);
  }
  return created;
}

export async function applyChecklistToNewEvent(
  tx: Prisma.TransactionClient,
  auditWriter: AuditWriter,
  event: { id: string; eventDate: Date; eventType: string | null },
): Promise<string[]> {
  const eventType = checklistEventType(event.eventType);
  const template = eventType ? await tx.opsFileRequirementTemplate.findUnique({ where: { eventType } }) : null;
  if (!template) return [];
  return addChecklistRequests(tx, auditWriter, event, template, { name: 'P.R.I.S.M.', role: OpsUserRole.System });
}
