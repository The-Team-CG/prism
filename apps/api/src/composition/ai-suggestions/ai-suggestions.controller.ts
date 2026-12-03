import { BadRequestException, Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import {
  aiSuggestionRoutes as routes,
  type ApproveAiSuggestionInput,
  type DeclineAiSuggestionInput,
  type PrismVerifiedEventActor,
} from '@prism/types';
import { AiSuggestionService } from './ai-suggestion.service';

function stepNumber(value: string): number {
  const step = Number(value);
  if (!Number.isInteger(step) || step < 0) throw new BadRequestException('Step must be a whole number');
  return step;
}

@Controller()
@UseGuards(EventSessionGuard)
export class AiSuggestionsController {
  constructor(
    private readonly suggestions: AiSuggestionService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.forEvent)
  forEvent(
    @RouteParam(routes.forEvent, 'eventId') eventId: string,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.suggestions.eventSuggestions(eventId, { ...this.access.resolveActor({}, verified), explicit: true });
  }

  @Endpoint(routes.approve)
  approve(
    @RouteParam(routes.approve, 'suggestionId') suggestionId: string,
    @RouteBody(routes.approve) body: ApproveAiSuggestionInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.suggestions.approve(suggestionId, body, { ...this.access.resolveActor({}, verified), explicit: true });
  }

  @Endpoint(routes.decline)
  decline(
    @RouteParam(routes.decline, 'suggestionId') suggestionId: string,
    @RouteBody(routes.decline) body: DeclineAiSuggestionInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.suggestions.decline(suggestionId, body, { ...this.access.resolveActor({}, verified), explicit: true });
  }

  @Endpoint(routes.retryStep)
  retryStep(
    @RouteParam(routes.retryStep, 'suggestionId') suggestionId: string,
    @RouteParam(routes.retryStep, 'step') step: string,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.suggestions.retryStep(suggestionId, stepNumber(step), { ...this.access.resolveActor({}, verified), explicit: true });
  }
}
