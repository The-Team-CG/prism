import compression from 'compression';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response } from 'express';

export const JSON_BODY_LIMIT = '4mb';

export function configureRequestBodies(app: NestExpressApplication) {
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
}

export function responseCompression() {
  return compression({ threshold: 1024, filter: shouldCompressResponse });
}

export function shouldCompressResponse(req: Request, res: Response): boolean {
  const contentType = String(res.getHeader('Content-Type') ?? '');
  if (contentType.startsWith('text/event-stream')) return false;
  return compression.filter(req, res);
}

export const CORS_PREFLIGHT_MAX_AGE_SECONDS = 2 * 60 * 60;
