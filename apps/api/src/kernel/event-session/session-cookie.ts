import type { Request, Response } from 'express';
import { PRISM_API_SESSION_COOKIE_NAMES, PRISM_API_TRUSTED_DEVICE_COOKIE_NAME, TRUSTED_DEVICE_DAYS, type PrismApiSessionPortal } from '@prism/types';
import { resolvePortalUrls, type PrismPortalUrls } from '../shared/portal-urls';


export const SESSION_COOKIE_DOMAIN_ENV = 'PRISM_SESSION_COOKIE_DOMAIN';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function sessionPortalForRole(role: string): PrismApiSessionPortal | null {
  if (role === 'client') return 'client';
  if (role === 'supplier') return 'supplier';
  if (role === 'pmcm-admin' || role === 'coordinator') return 'event';
  return null;
}

let cachedUrls: PrismPortalUrls | null = null;
function portalUrls(): PrismPortalUrls | null {
  if (cachedUrls) return cachedUrls;
  try {
    cachedUrls = resolvePortalUrls((name) => process.env[name]);
  } catch {
    return null;
  }
  return cachedUrls;
}

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function sessionPortalForOrigin(origin: string | undefined, urls: PrismPortalUrls | null = portalUrls()): PrismApiSessionPortal | null {
  const from = originOf(origin);
  if (!from || !urls) return null;
  for (const portal of Object.keys(PRISM_API_SESSION_COOKIE_NAMES) as PrismApiSessionPortal[]) {
    if (originOf(urls[portal]) === from) return portal;
  }
  return null;
}

export function readCookie(request: Pick<Request, 'headers'>, name: string): string | null {
  const header = request.headers.cookie;
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim();
      try {
        return decodeURIComponent(value) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function sessionTokenFromCookie(request: Pick<Request, 'headers' | 'method'>): string | null {
  if (!request.headers) return null;
  const origin = typeof request.headers.origin === 'string' ? request.headers.origin : undefined;
  const portal = sessionPortalForOrigin(origin);
  if (!portal) {
    if (!SAFE_METHODS.has((request.method ?? 'GET').toUpperCase())) return null;
    const referer = typeof request.headers.referer === 'string' ? request.headers.referer : undefined;
    const fromReferer = sessionPortalForOrigin(referer);
    return fromReferer ? readCookie(request, PRISM_API_SESSION_COOKIE_NAMES[fromReferer]) : null;
  }
  return readCookie(request, PRISM_API_SESSION_COOKIE_NAMES[portal]);
}

function cookieOptions(request: Pick<Request, 'secure'>, expires?: Date) {
  const domain = process.env[SESSION_COOKIE_DOMAIN_ENV]?.trim() || undefined;
  return {
    httpOnly: true,
    secure: Boolean(request.secure),
    sameSite: 'lax' as const,
    path: '/',
    ...(domain ? { domain } : {}),
    ...(expires ? { expires } : {}),
  };
}

export function setSessionCookie(request: Pick<Request, 'secure' | 'headers'>, response: Pick<Response, 'cookie'>, session: { accessToken: string; role: string; expiresAt: string }) {
  const portal = sessionPortalForRole(session.role);
  if (!portal) return;
  const origin = typeof request.headers?.origin === 'string' ? request.headers.origin : undefined;
  const from = sessionPortalForOrigin(origin);
  if (from !== portal && from !== 'client') return;
  response.cookie(PRISM_API_SESSION_COOKIE_NAMES[portal], session.accessToken, cookieOptions(request, new Date(session.expiresAt)));
}

export function trustedDeviceTokenFromCookie(request: Pick<Request, 'headers'>): string | undefined {
  return readCookie(request, PRISM_API_TRUSTED_DEVICE_COOKIE_NAME) ?? undefined;
}

export function setTrustedDeviceCookie(request: Pick<Request, 'secure'>, response: Pick<Response, 'cookie'>, token: string, now = new Date()) {
  const expires = new Date(now.getTime() + TRUSTED_DEVICE_DAYS * 24 * 60 * 60 * 1000);
  response.cookie(PRISM_API_TRUSTED_DEVICE_COOKIE_NAME, token, cookieOptions(request, expires));
}

export function clearSessionCookie(request: Pick<Request, 'secure' | 'headers'>, response: Pick<Response, 'clearCookie'>) {
  const origin = typeof request.headers.origin === 'string' ? request.headers.origin : undefined;
  const portal = sessionPortalForOrigin(origin);
  if (!portal) return;
  response.clearCookie(PRISM_API_SESSION_COOKIE_NAMES[portal], cookieOptions(request));
}

export function resetSessionCookiePortalUrls() {
  cachedUrls = null;
}
