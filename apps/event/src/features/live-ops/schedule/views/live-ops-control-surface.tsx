import type { PrismEventSchedule, PrismLiveOpsTimer } from '@prism/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@prism/ui/components/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@prism/ui/components/empty';
import { LiveOpsRunSheet } from './live-ops-run-sheet';

/** "45 min", "2 h 5 min", "less than a minute": how long, the way a coordinator reads a clock. */
export function formatTimerDuration(seconds: number) {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  if (minutes < 1) return 'less than a minute';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function timerStatusLine(timer: PrismLiveOpsTimer) {
  if (timer.status === 'complete') return 'Schedule complete';
  const duration = formatTimerDuration(timer.secondsRemaining ?? 0);
  return timer.status === 'active' ? `${duration} remaining` : `${duration} until the next segment`;
}

export function LiveOpsControlSurface({ eventId, schedule, timer }: { eventId: string; schedule: PrismEventSchedule; timer?: PrismLiveOpsTimer }) {
  return (
    <section aria-label="Live command schedule">
      <Card>
        <CardHeader>
          <CardTitle>Run window</CardTitle>
          {timer?.label || schedule.authored ? <CardDescription>{timer?.label ?? 'Schedule loaded'}</CardDescription> : null}
        </CardHeader>
        <CardContent className="grid gap-4">
          {timer && schedule.authored ? <p className="text-sm tabular-nums" role="status">{timerStatusLine(timer)}</p> : null}
          {schedule.authored ? (
            <LiveOpsRunSheet eventId={eventId} />
          ) : (
            <Empty className="border-0 p-4 md:p-4">
              <EmptyHeader>
                <EmptyTitle>No schedule yet</EmptyTitle>
                <EmptyDescription>Author the schedule under “Schedule and reports” below and the run sheet appears here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
