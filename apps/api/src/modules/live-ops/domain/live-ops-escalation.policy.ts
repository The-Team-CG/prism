import { LiveOpsEscalationLevel, isOpsConstantValue } from '@prism/kernel/event-core';

type LiveOpsEscalationLevelValue = (typeof LiveOpsEscalationLevel)[keyof typeof LiveOpsEscalationLevel];

const ESCALATABLE_LEVELS: readonly LiveOpsEscalationLevelValue[] = [
  LiveOpsEscalationLevel.RoleLead,
  LiveOpsEscalationLevel.Pmcm,
  LiveOpsEscalationLevel.Critical,
];

export class EscalationPolicyViolation extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EscalationPolicyViolation';
  }
}

export function resolveEscalationLevel(value?: string): LiveOpsEscalationLevelValue {
  const escalationLevel = value?.trim();
  if (!escalationLevel) return LiveOpsEscalationLevel.RoleLead;

  if (
    !isOpsConstantValue(LiveOpsEscalationLevel, escalationLevel) ||
    !ESCALATABLE_LEVELS.some((allowedLevel) => allowedLevel === escalationLevel)
  ) {
    throw new EscalationPolicyViolation('Unsupported escalation level');
  }

  return escalationLevel as LiveOpsEscalationLevelValue;
}
