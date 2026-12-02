import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { CORS_PREFLIGHT_MAX_AGE_SECONDS, configureRequestBodies, responseCompression } from './common/http-transport';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';
import { parseTrustProxySetting, TRUST_PROXY_ENV } from './common/trust-proxy-setting';

type CorsCallback = (err: Error | null, allow?: boolean) => void;

const frontendOrigins = [
  'http://localhost:3001',
  'http://localhost:3002',
  'http://localhost:3003',
  'http://localhost:3004',
];

function getAllowedOrigins() {
  return [
    ...frontendOrigins,
    ...(process.env.CORS_ORIGIN ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  ];
}

async function bootstrap() {
  const trustProxy = parseTrustProxySetting(process.env[TRUST_PROXY_ENV]);
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(), { rawBody: true });
  app.set('trust proxy', trustProxy);
  configureRequestBodies(app);

  app.enableShutdownHooks();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(responseCompression());

  app.setGlobalPrefix('api', {
    exclude: ['health'],
  });

  app.useGlobalFilters(new PrismaExceptionFilter());

  app.enableCors({
    origin: (origin: string | undefined, callback: CorsCallback) => {
      const allowedOrigins = getAllowedOrigins();

      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
    maxAge: CORS_PREFLIGHT_MAX_AGE_SECONDS,
  });

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
  console.log(`p.r.i.s.m api listening on port ${port}`);
}

bootstrap().catch((error: unknown) => {
  new Logger('Bootstrap').error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
