export const EMAIL_SIGN_IN_CODE_DELIVERY = Symbol('EMAIL_SIGN_IN_CODE_DELIVERY');

export interface EmailSignInCodeDeliveryPort {
  deliver(input: { recipient: string; code: string; portalName: string }): Promise<void>;
}
