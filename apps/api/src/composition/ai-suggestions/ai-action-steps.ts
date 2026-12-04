import { Inject, Injectable } from '@nestjs/common';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { COMMERCIAL_WORKFLOW_COMMANDS, type CommercialWorkflowCommands } from '@prism/contexts/commercial';
import { LIVE_OPS_COMMANDS, type LiveOpsCommands } from '@prism/contexts/live-ops';
import type { AiAction } from '@prism/types';

export const CALL_SUPPLIER_WITHIN_MS = 15 * 60 * 1000;

@Injectable()
export class AiActionSteps {
  constructor(
    @Inject(COMMERCIAL_WORKFLOW_COMMANDS) private readonly commercial: CommercialWorkflowCommands,
    @Inject(LIVE_OPS_COMMANDS) private readonly liveOps: LiveOpsCommands,
  ) {}

  async run(action: AiAction, actor: ResolvedEventOpsActor, now = new Date()): Promise<string | null> {
    switch (action.kind) {
      case 'request_supplier_quote': {
        const [request] = await this.commercial.requestSupplierQuotes(action.eventId, { categoryId: action.categoryId, supplierIds: [action.supplierId] }, actor);
        return request?.id ?? null;
      }
      case 'log_urgent_issue': {
        const issue = await this.liveOps.createUrgentIssue(action.eventId, {
          title: `${action.supplierName} hasn't arrived`,
          description: `${action.supplierName} (${action.category}) missed their ingress window and hasn't checked in. Logged from a P.R.I.S.M suggestion.`,
          severity: 'high',
          affectedArea: action.category,
        }, actor);
        return issue.id;
      }
      case 'ask_to_call_supplier': {
        const task = await this.liveOps.createEventDayTask(action.eventId, {
          title: `Call ${action.supplierName} now`,
          priority: 'high',
          notes: `${action.supplierName} missed their ingress window. Ask when they will arrive and update the live desk.`,
          dueAt: new Date(now.getTime() + CALL_SUPPLIER_WITHIN_MS).toISOString(),
        }, actor);
        return task.id;
      }
    }
  }
}
