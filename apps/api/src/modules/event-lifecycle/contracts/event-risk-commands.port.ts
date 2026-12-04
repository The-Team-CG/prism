import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { PrismEventRiskView, RiskLevel } from '@prism/types';

export const EVENT_RISK_COMMANDS = Symbol('EVENT_RISK_COMMANDS');

export type RaiseEventRiskInput = { level: RiskLevel; note: string; expectedRevision: number };

export interface EventRiskCommands {
  raiseLevel(eventId: string, input: RaiseEventRiskInput, actor: ResolvedEventOpsActor): Promise<PrismEventRiskView>;
}
