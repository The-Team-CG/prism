export type GuestAccessDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

type Window = { count: number; resetAt: number };

const MAX_TRACKED_KEYS = 5000;

export class GuestAccessLimiter {
  private readonly windows = new Map<string, Window>();

  consume(key: string, max: number, windowMs: number, now: number = Date.now()): GuestAccessDecision {
    const current = this.windows.get(key);
    if (!current || current.resetAt <= now) {
      this.remember(key, { count: 1, resetAt: now + windowMs }, now);
      return { allowed: true };
    }
    if (current.count >= max) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
    }
    current.count += 1;
    return { allowed: true };
  }

  isTracking(key: string, now: number = Date.now()): boolean {
    const current = this.windows.get(key);
    return Boolean(current && current.resetAt > now);
  }

  private remember(key: string, window: Window, now: number) {
    if (this.windows.size >= MAX_TRACKED_KEYS) {
      for (const [existing, value] of this.windows) {
        if (value.resetAt <= now) this.windows.delete(existing);
      }
      while (this.windows.size >= MAX_TRACKED_KEYS) {
        const oldest = this.windows.keys().next().value;
        if (oldest === undefined) break;
        this.windows.delete(oldest);
      }
    }
    this.windows.set(key, window);
  }
}
