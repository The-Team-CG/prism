import { applyDecorators, Module, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

const PUBLIC_THROTTLER = 'default';
const MINUTE_MS = 60_000;

export const PUBLIC_RATE_LIMITS = {
  authentication: { limit: 20, ttl: MINUTE_MS },
  accountRequest: { limit: 5, ttl: MINUTE_MS },
  publicSubmission: { limit: 10, ttl: MINUTE_MS },
  inquiryDraft: { limit: 40, ttl: MINUTE_MS },
} as const;

export type PublicRateLimitPolicy = keyof typeof PUBLIC_RATE_LIMITS;

@Module({
  imports: [ThrottlerModule.forRoot([{ name: PUBLIC_THROTTLER, ...PUBLIC_RATE_LIMITS.publicSubmission }])],
  exports: [ThrottlerModule],
})
export class PublicRateLimitModule {}

export function PublicRateLimit(policy: PublicRateLimitPolicy) {
  return applyDecorators(UseGuards(ThrottlerGuard), Throttle({ [PUBLIC_THROTTLER]: PUBLIC_RATE_LIMITS[policy] }));
}
