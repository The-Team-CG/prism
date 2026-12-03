import type {
  BlockEventDayTaskInput,
  CoordinatorRole,
  CreateEventDayTaskInput,
  CreateUrgentIssueInput,
  EscalateLiveOpsInput,
  EscalateEventDayTaskInput,
  PrismCoordinator,
  PrismCoordinatorSuggestion,
  PrismEvent,
  PrismEventDayStatusFeed,
  PrismLiveOps,
  ReplaceCoordinatorAssignmentInput,
  UpdateCoordinatorAttendanceInput,
  UpdateEventDayTaskInput,
  UpdateUrgentIssueInput,
  VerifySupplierStatusInput,
  DecideEventTaskReassignmentInput,
} from "@prism/types";
import { hasEventDatePassed, prismCalendarDateKey } from "@prism/types";
import { useLiveOperationsWorkspaceViewModel } from "../view-models/use-live-operations-workspace-view-model";
import { LiveOpsDesk, LiveOpsOverview } from "./live-ops-sections";
import { EventDaySuggestionCards } from "../../event-day-suggestions/views/event-day-suggestion-cards";

export function LiveOperationsWorkspace({
  event,
  liveOps,
  statusFeed,
  coordinators,
  busy,
  onReload,
  onCreateTask,
  onUpdateTask,
  onBlockTask,
  onUnblockTask,
  onEscalateTask,
  onCreateIssue,
  onUpdateIssue,
  onEscalateIssue,
  onUpdateCoordinatorAttendance,
  onReplaceCoordinator,
  onLoadCoordinatorSuggestions,
  onVerifySupplierStatus,
  onDecideTaskReassignment,
}: {
  event: PrismEvent;
  liveOps: PrismLiveOps | null;
  statusFeed: PrismEventDayStatusFeed | null;
  coordinators: PrismCoordinator[];
  busy: boolean;
  onReload: () => Promise<void>;
  onCreateTask: (input: CreateEventDayTaskInput) => Promise<boolean | void>;
  onUpdateTask: (taskId: string, input: UpdateEventDayTaskInput) => Promise<void>;
  onBlockTask: (taskId: string, input: BlockEventDayTaskInput) => Promise<boolean | void>;
  onUnblockTask: (taskId: string) => Promise<void>;
  onEscalateTask: (taskId: string, input: EscalateEventDayTaskInput) => Promise<void>;
  onCreateIssue: (input: CreateUrgentIssueInput) => Promise<boolean | void>;
  onUpdateIssue: (issueId: string, input: UpdateUrgentIssueInput) => Promise<void>;
  onEscalateIssue: (issueId: string, input: EscalateLiveOpsInput) => Promise<void>;
  onUpdateCoordinatorAttendance: (assignmentId: string, input: UpdateCoordinatorAttendanceInput) => Promise<void>;
  onReplaceCoordinator: (assignmentId: string, input: ReplaceCoordinatorAssignmentInput) => Promise<void>;
  onLoadCoordinatorSuggestions: (role: CoordinatorRole, skills: string[]) => Promise<PrismCoordinatorSuggestion[]>;
  onVerifySupplierStatus: (requestId: string, input: VerifySupplierStatusInput) => Promise<void>;
  onDecideTaskReassignment: (requestId: string, input: DecideEventTaskReassignmentInput) => Promise<void>;
}) {
  const vm = useLiveOperationsWorkspaceViewModel({ liveOps, busy, onCreateTask, onCreateIssue, onBlockTask, onUnblockTask });
  const today = prismCalendarDateKey();
  const ended = hasEventDatePassed(event.eventDate, today);
  const before = !ended && event.eventDate.slice(0, 10) > today;

  return (
    <div className="space-y-4">
      <LiveOpsOverview
        event={event}
        liveOps={liveOps}
        metrics={vm.metrics}
        busy={busy}
        stage={ended ? "after" : before ? "before" : "day"}
        today={today}
        onReload={onReload}
      />
      {!ended && !before ? <EventDaySuggestionCards eventId={event.id} audience="pmcm" /> : null}
      {liveOps ? (
        <LiveOpsDesk
          eventId={event.id}
          liveOps={liveOps}
          statusFeed={statusFeed}
          coordinators={coordinators}
          busy={busy}
          readOnly={ended}
          beforeDay={before}
          vm={vm}
          onUpdateTask={onUpdateTask}
          onEscalateTask={onEscalateTask}
          onUpdateIssue={onUpdateIssue}
          onEscalateIssue={onEscalateIssue}
          onUpdateCoordinatorAttendance={onUpdateCoordinatorAttendance}
          onReplaceCoordinator={onReplaceCoordinator}
          onLoadCoordinatorSuggestions={onLoadCoordinatorSuggestions}
          onVerifySupplierStatus={onVerifySupplierStatus}
          onDecideTaskReassignment={onDecideTaskReassignment}
        />
      ) : (
        <section className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
          Event-day live operations have not been loaded yet.
        </section>
      )}
    </div>
  );
}
