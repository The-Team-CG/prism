import type { OpsUser } from '@prisma/client';
import { OpsUserRole } from '@prism/kernel/event-core';

export function twoFactorRequired(user: Pick<OpsUser, 'role' | 'twoFactorOptional'>): boolean {
  return user.role === OpsUserRole.PmcmAdmin && !user.twoFactorOptional;
}
