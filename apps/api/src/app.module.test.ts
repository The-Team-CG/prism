import { describe, expect, it, vi } from 'vitest';
import { Controller, Get } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ApplicationConfig } from '@nestjs/core/application-config';
import { NestContainer } from '@nestjs/core/injector/container';
import { MetadataScanner } from '@nestjs/core/metadata-scanner';
import { NoopGraphInspector } from '@nestjs/core/inspector/noop-graph-inspector';
import { DependenciesScanner } from '@nestjs/core/scanner';
import { PrismaService } from '@prism/kernel/database';
import { COMMAND_RECEIPT_STORE } from '@prism/kernel/event-core';
import { PLATFORM_REFERENCE_READ_MODEL } from '@prism/contexts/read-models';
import { LIFECYCLE_PRIVACY_REDACTOR } from '@prism/contexts/event-lifecycle';
import { COMMERCIAL_PRIVACY_REDACTOR } from '@prism/contexts/commercial';
import { OPERATIONS_PRIVACY_REDACTOR } from '@prism/contexts/operations';
import { IDENTITY_PRIVACY_REDACTOR } from '@prism/contexts/identity-access';
import { CommercialModule } from './modules/commercial/commercial.module';
import { EventLifecycleModule } from './modules/event-lifecycle/event-lifecycle.module';
import { IdentityAccessModule } from './modules/identity-access/identity-access.module';
import { OperationsModule } from './modules/operations/operations.module';
import { PlatformOpsModule } from './modules/platform-ops/platform-ops.module';
import { PrivacyOperationsService } from './modules/platform-ops/application/trust/privacy-operations.service';
import { PlatformPrivacyModule } from './modules/platform-ops/platform-privacy.module';
import { AppModule } from './app.module';

@Controller('probe')
class RateLimitProbeController {
  @Get()
  read() { return { ready: true }; }
}

describe('AppModule', () => {
  it('boots the rate-limit guard and enforces its request budget', async () => {
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 1 }])],
      controllers: [RateLimitProbeController],
      providers: [ThrottlerGuard],
    }).compile();
    const app = module.createNestApplication();
    app.useGlobalGuards(module.get(ThrottlerGuard));
    try {
      await app.listen(0, '127.0.0.1');
      const endpoint = `${await app.getUrl()}/probe`;
      const first = await fetch(endpoint);
      expect(first.status).toBe(200);
      expect(await first.json()).toEqual({ ready: true });
      expect((await fetch(endpoint)).status).toBe(429);
    } finally {
      await app.close();
    }
  });

  it('resolves every provider the application injects', async () => {
    vi.stubEnv('PRISM_CLIENT_PORTAL_URL', 'http://localhost:3001');
    vi.stubEnv('PRISM_SUPPLIER_PORTAL_URL', 'http://localhost:3002');
    vi.stubEnv('PRISM_GUEST_PORTAL_URL', 'http://localhost:3003');
    vi.stubEnv('PRISM_EVENT_PORTAL_URL', 'http://localhost:3004');
    vi.stubEnv('PRISM_MAIL_TRANSPORT', 'log');
    try {
      const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue({}).compile();
      await module.close();
    } finally {
      vi.unstubAllEnvs();
    }
  }, 120_000);

  it('scans the whole module graph without instantiating providers', async () => {
    for (const contextModule of [CommercialModule, EventLifecycleModule, IdentityAccessModule, OperationsModule, PlatformOpsModule, PlatformPrivacyModule]) {
      const exports = Reflect.getMetadata('exports', contextModule) as unknown[];
      expect(exports.flatMap((provider, index) => provider === undefined ? [index] : []), `${contextModule.name} undefined export positions`).toEqual([]);
    }
    const applicationConfig = new ApplicationConfig();
    const container = new NestContainer(applicationConfig, { abortOnError: false });
    const scanner = new DependenciesScanner(container, new MetadataScanner(), NoopGraphInspector, applicationConfig);

    await scanner.scan(AppModule);

    expect([...container.getModules().values()].some(({ metatype }) => metatype === AppModule)).toBe(true);
    expect([...container.getModules().values()].some(({ metatype }) => metatype === PlatformPrivacyModule)).toBe(true);
    expect([...container.getModules().values()].some(({ providers }) => providers.has(COMMAND_RECEIPT_STORE))).toBe(true);
    expect([...container.getModules().values()].some(({ providers }) => providers.has(PLATFORM_REFERENCE_READ_MODEL))).toBe(true);
    expect([...container.getModules().values()].some(({ providers }) => providers.has(PrivacyOperationsService))).toBe(true);
    expect([LIFECYCLE_PRIVACY_REDACTOR, COMMERCIAL_PRIVACY_REDACTOR, OPERATIONS_PRIVACY_REDACTOR, IDENTITY_PRIVACY_REDACTOR]
      .every((token) => [...container.getModules().values()].some(({ providers }) => providers.has(token)))).toBe(true);
  });
});
