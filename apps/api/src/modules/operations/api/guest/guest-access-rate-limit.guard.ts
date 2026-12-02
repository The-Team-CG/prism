import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { GuestAccessLimiter } from '../../application/guest/guest-access-limiter';

type GuestRequest = { ip?: string; method: string; params?: Record<string, string | undefined> };
type GuestResponse = { setHeader?: (name: string, value: string) => void };

const LOOKUP_POLICY = { name: 'lookup', max: 240, windowMs: 60_000 } as const;
const WRITE_POLICY = { name: 'write', max: 120, windowMs: 60_000 } as const;
const CODE_POLICY = { name: 'codes', max: 12, windowMs: 10 * 60_000 } as const;

function shortHash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
}

@Injectable()
export class GuestAccessRateLimitGuard implements CanActivate {
  private readonly limiter = new GuestAccessLimiter();
  private readonly logger = new Logger(GuestAccessRateLimitGuard.name);

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<GuestRequest>();
    const policy = request.method === 'GET' ? LOOKUP_POLICY : WRITE_POLICY;
    const address = request.ip || 'unknown';
    const key = [policy.name, address, policy.name === 'write' ? request.params?.accessCode ?? '' : ''].join('|');

    const newCode = policy.name === 'write' && !this.limiter.isTracking(key);
    const codes = newCode ? this.limiter.consume([CODE_POLICY.name, address].join('|'), CODE_POLICY.max, CODE_POLICY.windowMs) : { allowed: true as const };
    const decision = codes.allowed ? this.limiter.consume(key, policy.max, policy.windowMs) : codes;
    if (decision.allowed) return true;

    http.getResponse<GuestResponse>().setHeader?.('Retry-After', String(decision.retryAfterSeconds));
    this.logger.warn(`Guest ${codes.allowed ? policy.name : CODE_POLICY.name} limit reached for client ${shortHash(address)}`);
    throw new HttpException(
      { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Too many guest requests. Try again shortly.' },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
