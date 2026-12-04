import { describe, expect, it } from 'vitest';
import { PrismaAiAutonomySettingsStore } from './ai-autonomy-settings.store';

function memoryTable() {
  const rows = new Map<string, { key: string; enabled: boolean; updatedBy: string }>();
  return {
    rows,
    opsAiAutonomySetting: {
      findMany: async ({ where }: { where: { enabled: boolean } }) => [...rows.values()].filter((row) => row.enabled === where.enabled).map(({ key }) => ({ key })),
      upsert: async ({ where, create, update }: { where: { key: string }; create: { key: string; enabled: boolean; updatedBy: string }; update: { enabled: boolean; updatedBy: string } }) => {
        rows.set(where.key, rows.has(where.key) ? { ...rows.get(where.key)!, ...update } : create);
      },
    },
  };
}

describe('PrismaAiAutonomySettingsStore', () => {
  it('ships with nothing switched on, then reads back exactly what PMCM changed', async () => {
    const table = memoryTable();
    const store = new PrismaAiAutonomySettingsStore(table as never);
    expect(await store.read()).toEqual({ standardChanges: false, askFirst: new Set(), pausedEventIds: new Set() });

    await store.setStandardChanges(true, 'Joy');
    await store.setAskFirst('remind_supplier_to_quote', true, 'Joy');
    await store.setEventPaused('evt_gala', true, 'Joy');
    await store.setEventPaused('evt_launch', true, 'Joy');
    await store.setEventPaused('evt_launch', false, 'Mark');

    expect(await store.read()).toEqual({ standardChanges: true, askFirst: new Set(['remind_supplier_to_quote']), pausedEventIds: new Set(['evt_gala']) });
    expect(table.rows.get('paused_event:evt_launch')).toMatchObject({ enabled: false, updatedBy: 'Mark' });
  });
});
