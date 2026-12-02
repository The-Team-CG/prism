import type { ConfigService } from '@nestjs/config';

export const PRISM_SESSION_SECRET_ENV = 'PRISM_SESSION_SECRET';
export const MIN_SESSION_SECRET_LENGTH = 32;
export const PRISM_SESSION_TTL_ENV = 'PRISM_SESSION_TTL_SECONDS';
export const PRISM_SESSION_TTL_ROLE_ENV_PREFIX = 'PRISM_SESSION_TTL_SECONDS_';

export function readSessionSecret(config: Pick<ConfigService, 'get'>): string {
  const secret = config.get<string>(PRISM_SESSION_SECRET_ENV);
  if (!secret || secret.length < MIN_SESSION_SECRET_LENGTH) {
    throw new Error(`${PRISM_SESSION_SECRET_ENV} must be configured with at least ${MIN_SESSION_SECRET_LENGTH} characters`);
  }
  return secret;
}

export function isSessionTtlText(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim());
}

export function parseSessionTtlSeconds(value: string | undefined, name: string): number {
  if (value === undefined || !isSessionTtlText(value)) {
    throw new Error(`${name} must be set to a positive whole number of seconds`);
  }
  return Number(value.trim());
}
