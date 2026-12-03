import { Inject, Injectable } from '@nestjs/common';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { COMMERCIAL_WORKFLOW_COMMANDS, type CommercialWorkflowCommands } from '@prism/contexts/commercial';
import type { AiAction } from '@prism/types';

@Injectable()
export class AiActionSteps {
  constructor(@Inject(COMMERCIAL_WORKFLOW_COMMANDS) private readonly commercial: CommercialWorkflowCommands) {}

  async run(action: AiAction, actor: ResolvedEventOpsActor): Promise<void> {
    switch (action.kind) {
      case 'request_supplier_quote':
        await this.commercial.requestSupplierQuotes(action.eventId, { categoryId: action.categoryId, supplierIds: [action.supplierId] }, actor);
        return;
    }
  }
}
