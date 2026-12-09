import { Global, Module } from '@nestjs/common';
import {
  PLATFORM_REFERENCE_READ_MODEL,
  PLATFORM_RETENTION_READ_MODEL,
  PRISM_CHAT_READ_MODEL,
  PORTAL_CHAT_READ_MODEL,
  PlatformReferenceReadModelsService,
  PlatformRetentionReadModelsService,
  PrismChatReadModelsService,
  PortalChatReadModelsService,
} from '@prism/contexts/read-models';
import { ReadModelsModule } from '../modules/read-models/read-models.module';

@Global()
@Module({
  imports: [ReadModelsModule],
  providers: [
    { provide: PLATFORM_REFERENCE_READ_MODEL, useExisting: PlatformReferenceReadModelsService },
    { provide: PLATFORM_RETENTION_READ_MODEL, useExisting: PlatformRetentionReadModelsService },
    { provide: PRISM_CHAT_READ_MODEL, useExisting: PrismChatReadModelsService },
    { provide: PORTAL_CHAT_READ_MODEL, useExisting: PortalChatReadModelsService },
  ],
  exports: [PLATFORM_REFERENCE_READ_MODEL, PLATFORM_RETENTION_READ_MODEL, PRISM_CHAT_READ_MODEL, PORTAL_CHAT_READ_MODEL],
})
export class PlatformReferenceReadersModule {}
