import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { EventSessionGuard } from '@prism/kernel/event-session';
import { AiSuggestionsController } from './ai-suggestions.controller';

const verified = { id: 'usr_joy', actorId: 'usr_joy', role: 'pmcm-admin', actorRole: 'pmcm-admin', name: 'Joy', actorName: 'Joy' };

function setup() {
  const suggestions = { approve: vi.fn(async () => ({})), decline: vi.fn(async () => ({})), retryStep: vi.fn(async () => ({})) };
  const access = { resolveActor: vi.fn(() => ({ id: 'usr_joy', role: 'pmcm-admin', name: 'Joy' })) };
  return { controller: new AiSuggestionsController(suggestions as never, access as never), suggestions, access };
}

describe('AiSuggestionsController', () => {
  it('sits behind a verified session', () => {
    expect(Reflect.getMetadata('__guards__', AiSuggestionsController)).toContain(EventSessionGuard);
  });

  it('decides as the person in the verified session, never as a name the caller sends', async () => {
    const { controller, suggestions, access } = setup();

    await controller.approve('sug_1', { skippedSteps: [1] }, verified as never);
    await controller.decline('sug_1', { reason: 'not_needed' }, verified as never);
    await controller.retryStep('sug_1', '2', verified as never);

    expect(access.resolveActor).toHaveBeenCalledWith({}, verified);
    const actor = { id: 'usr_joy', role: 'pmcm-admin', name: 'Joy', explicit: true };
    expect(suggestions.approve).toHaveBeenCalledWith('sug_1', { skippedSteps: [1] }, actor);
    expect(suggestions.decline).toHaveBeenCalledWith('sug_1', { reason: 'not_needed' }, actor);
    expect(suggestions.retryStep).toHaveBeenCalledWith('sug_1', 2, actor);
  });

  it('refuses a step that is not a whole number before anything runs', () => {
    const { controller, suggestions } = setup();

    for (const step of ['-1', '1.5', 'first']) {
      expect(() => controller.retryStep('sug_1', step, verified as never)).toThrow(BadRequestException);
    }
    expect(suggestions.retryStep).not.toHaveBeenCalled();
  });
});
