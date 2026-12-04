import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';

export const PRISM_ACTOR: ResolvedEventOpsActor = {
  id: 'system:prism-assistant',
  role: OpsUserRole.System,
  name: 'P.R.I.S.M',
  email: 'system@prism.local',
  explicit: true,
  verified: true,
};
