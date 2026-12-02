export const VIBER_BOT = Symbol('VIBER_BOT');

export type ViberSendResult =
  | { status: 'accepted'; messageToken: string }
  | { status: 'retryable_failure'; reason: string }
  | { status: 'not_subscribed'; reason: string }
  | { status: 'permanent_failure'; reason: string };

export interface ViberBot {
  readonly botUri: string;
  readonly senderName: string;
  sendText(receiverId: string, text: string): Promise<ViberSendResult>;
  verifySignature(rawBody: Buffer, signature: string | undefined): boolean;
}
