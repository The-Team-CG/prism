export const ACCOUNT_PASSWORD_CONFIRMATION = Symbol('ACCOUNT_PASSWORD_CONFIRMATION');

export interface AccountPasswordConfirmation {
  confirmPassword(accountId: string, password: string): Promise<Date>;
}
