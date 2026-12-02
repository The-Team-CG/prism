export const GAME_RATE_LIMITER = Symbol('GAME_RATE_LIMITER');

export type GameRateLimitAction = 'lobby_read' | 'pin_attempt' | 'pin_failure_check' | 'failed_pin_attempt' | 'lobby_start' | 'join' | 'submit_answer' | 'submit_vote';

export type GameRateLimitRequest =
  | {
      action: 'lobby_read';
      sourceFingerprint: string;
      globalBudgetKey: string;
    }
  | {
      eventId: string;
      action: 'lobby_read';
      sourceFingerprint: string;
      globalBudgetKey: string;
    }
  | {
      eventId?: string;
      action: 'pin_attempt' | 'join';
      sourceFingerprint: string;
      globalBudgetKey: string;
    }
  | {
      eventId?: string;
      action: 'failed_pin_attempt';
      sourceFingerprint: string;
      submittedPinDigest: string;
      globalBudgetKey: string;
    }
  | {
      eventId?: string;
      action: 'pin_failure_check';
      sourceFingerprint: string;
      submittedPinDigest: string;
      globalBudgetKey: string;
    }
  | {
      action: 'lobby_start';
      sourceFingerprint: string;
      globalBudgetKey: string;
    }
  | {
      eventId: string;
      action: 'lobby_start';
      sourceFingerprint: string;
      globalBudgetKey: string;
    }
  | {
      eventId: string;
      action: 'submit_answer' | 'submit_vote';
      participantTokenId: string;
      sourceFingerprint?: string;
      globalBudgetKey?: string;
    };

export interface GameRateLimiterPort {
  consume(input: GameRateLimitRequest): Promise<{ allowed: boolean; retryAfterSeconds?: number }>;
}
