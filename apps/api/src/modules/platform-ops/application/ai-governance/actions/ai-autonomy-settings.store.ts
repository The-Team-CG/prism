import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import type { AiAutonomySettings, AiAutonomySettingsStore } from '../../../contracts/ai-governance/ai-action-run-store.port';

export const STANDARD_CHANGES_KEY = 'standard_changes';
export const ASK_FIRST_PREFIX = 'ask_first:';
export const PAUSED_EVENT_PREFIX = 'paused_event:';
const MAX_SETTINGS = 500;

@Injectable()
export class PrismaAiAutonomySettingsStore implements AiAutonomySettingsStore {
  constructor(private readonly prisma: PrismaService) {}

  async read(): Promise<AiAutonomySettings> {
    const rows = await this.prisma.opsAiAutonomySetting.findMany({ where: { enabled: true }, select: { key: true }, take: MAX_SETTINGS });
    const keys = rows.map((row) => row.key);
    const withPrefix = (prefix: string) => new Set(keys.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length)));
    return { standardChanges: keys.includes(STANDARD_CHANGES_KEY), askFirst: withPrefix(ASK_FIRST_PREFIX), pausedEventIds: withPrefix(PAUSED_EVENT_PREFIX) };
  }

  setStandardChanges(enabled: boolean, updatedBy: string) {
    return this.write(STANDARD_CHANGES_KEY, enabled, updatedBy);
  }

  setAskFirst(kind: string, askFirst: boolean, updatedBy: string) {
    return this.write(`${ASK_FIRST_PREFIX}${kind}`, askFirst, updatedBy);
  }

  setEventPaused(eventId: string, paused: boolean, updatedBy: string) {
    return this.write(`${PAUSED_EVENT_PREFIX}${eventId}`, paused, updatedBy);
  }

  private async write(key: string, enabled: boolean, updatedBy: string) {
    await this.prisma.opsAiAutonomySetting.upsert({ where: { key }, create: { key, enabled, updatedBy }, update: { enabled, updatedBy } });
  }
}
