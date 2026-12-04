import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import { AI_ACTION_RUN_STORE, AI_AUTONOMY_SETTINGS, type AiActionRunStore, type AiAutonomySettingsStore } from '@prism/contexts/platform-ops';
import { PRISM_ACTOR } from './prism-actor';
import {
  AI_ACTION_CATALOG,
  AI_ACTION_DESCRIPTIONS,
  AI_STANDARD_ACTION_KINDS,
  type AiActionKind,
  type PrismAiAutonomy,
  type UpdateAiAutonomyInput,
} from '@prism/types';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AiAutonomyService {
  constructor(
    @Inject(AI_AUTONOMY_SETTINGS) private readonly settings: AiAutonomySettingsStore,
    private readonly access: EventAccessPolicyService,
    @Inject(AI_ACTION_RUN_STORE) private readonly runs: AiActionRunStore,
  ) {}

  async read(actor: ResolvedEventOpsActor, now = new Date()): Promise<PrismAiAutonomy> {
    await this.access.requireActorRole(actor, ['pmcm-admin'], 'P.R.I.S.M assistant settings');
    const settings = await this.settings.read();
    const since = new Date(now.getTime() - DAY_MS);
    const done = new Map(await Promise.all(AI_STANDARD_ACTION_KINDS.map(async (kind) => [kind, await this.runs.countRunsSince(kind, PRISM_ACTOR.name, since)] as const)));
    return {
      standardChanges: settings.standardChanges,
      jobs: (Object.keys(AI_ACTION_CATALOG) as AiActionKind[]).map((kind) => ({
        kind,
        description: AI_ACTION_DESCRIPTIONS[kind],
        changeType: AI_ACTION_CATALOG[kind].changeType,
        ownerRole: AI_ACTION_CATALOG[kind].ownerRole,
        dailyCap: AI_ACTION_CATALOG[kind].dailyCap,
        doneOnItsOwn: done.get(kind) ?? null,
        askFirst: AI_ACTION_CATALOG[kind].changeType !== 'standard' || settings.askFirst.has(kind),
      })),
      pausedEventIds: [...settings.pausedEventIds].sort(),
    };
  }

  async update(input: UpdateAiAutonomyInput, actor: ResolvedEventOpsActor): Promise<PrismAiAutonomy> {
    await this.access.requireActorRole(actor, ['pmcm-admin'], 'P.R.I.S.M assistant settings');
    if (input.askFirst && !AI_STANDARD_ACTION_KINDS.includes(input.askFirst.kind as AiActionKind)) {
      throw new BadRequestException('Only jobs P.R.I.S.M does on its own have an "Ask me first" setting');
    }
    if (input.standardChanges !== undefined) await this.settings.setStandardChanges(input.standardChanges, actor.name);
    if (input.askFirst) await this.settings.setAskFirst(input.askFirst.kind, input.askFirst.value, actor.name);
    if (input.pausedEvent) await this.settings.setEventPaused(input.pausedEvent.eventId, input.pausedEvent.paused, actor.name);
    return this.read(actor);
  }
}
