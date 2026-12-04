import { Injectable } from '@nestjs/common';
import { PRISM_CHAT_LIMITS } from '@prism/types';

const HOUR_MS = 3_600_000;

export type PrismChatTurn =
  | { granted: true; finish(): void }
  | { granted: false; reason: 'busy' }
  | { granted: false; reason: 'spent'; nextAt: Date };

@Injectable()
export class PrismChatQuota {
  private readonly asked = new Map<string, number[]>();
  private readonly answering = new Set<string>();

  private recent(asker: string, now: Date) {
    const since = now.getTime() - HOUR_MS;
    const kept = (this.asked.get(asker) ?? []).filter((at) => at > since);
    if (kept.length) this.asked.set(asker, kept);
    else this.asked.delete(asker);
    return kept;
  }

  left(asker: string, now: Date): number {
    return Math.max(0, PRISM_CHAT_LIMITS.questionsPerHour - this.recent(asker, now).length);
  }

  begin(asker: string, now: Date): PrismChatTurn {
    if (this.answering.has(asker)) return { granted: false, reason: 'busy' };
    const recent = this.recent(asker, now);
    if (recent.length >= PRISM_CHAT_LIMITS.questionsPerHour) return { granted: false, reason: 'spent', nextAt: new Date(recent[0] + HOUR_MS) };
    this.asked.set(asker, [...recent, now.getTime()]);
    this.answering.add(asker);
    return { granted: true, finish: () => this.answering.delete(asker) };
  }
}
