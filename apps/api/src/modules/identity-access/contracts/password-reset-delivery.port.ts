export const PASSWORD_RESET_DELIVERY = Symbol('PASSWORD_RESET_DELIVERY');

export const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;

export interface PasswordResetDeliveryPort {
  deliver(input: { recipient: string; resetUrl: string }): Promise<void>;
}
