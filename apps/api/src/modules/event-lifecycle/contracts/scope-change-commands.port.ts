import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { PrismScopeChangeRequest, ScopeChangeImpactInput } from '@prism/types';

export const SCOPE_CHANGE_COMMANDS = Symbol('SCOPE_CHANGE_COMMANDS');

export interface ScopeChangeCommands {
  startReviewWithLikelyImpact(eventId: string, requestId: string, impacts: ScopeChangeImpactInput, actor: ResolvedEventOpsActor): Promise<PrismScopeChangeRequest>;
}
