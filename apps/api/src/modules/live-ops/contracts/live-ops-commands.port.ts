import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { CreateEventDayTaskInput, CreateUrgentIssueInput, EscalateLiveOpsInput, UpdateUrgentIssueInput } from '@prism/types';

export const LIVE_OPS_COMMANDS = Symbol('LIVE_OPS_COMMANDS');

export interface LiveOpsCommands {
  requireEventDayParticipant(eventId: string, actor: ResolvedEventOpsActor): Promise<void>;
  createUrgentIssue(eventId: string, input: CreateUrgentIssueInput, actor: ResolvedEventOpsActor): Promise<{ id: string }>;
  updateUrgentIssue(eventId: string, issueId: string, input: UpdateUrgentIssueInput, actor: ResolvedEventOpsActor): Promise<{ id: string }>;
  escalateUrgentIssue(eventId: string, issueId: string, input: EscalateLiveOpsInput, actor: ResolvedEventOpsActor): Promise<{ id: string }>;
  createEventDayTask(eventId: string, input: CreateEventDayTaskInput, actor: ResolvedEventOpsActor): Promise<{ id: string }>;
}
