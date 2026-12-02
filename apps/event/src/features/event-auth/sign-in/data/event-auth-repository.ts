import { createEventOpsClient } from "@prism/api-client";
import { eventApi } from "@/lib/prism-api";
import { readStoredEventSession, saveEventSession, type EventSession } from "@/app/lib/session";
import { PRISM_PRIVACY_NOTICE_VERSION } from "@prism/types";

import type {
  ActivateAccountInput,
  PrismSignInSession,
  PrismAuthResponse,
  PrismTwoFactorSetup,
  PrismTwoFactorQr,
} from "@prism/types";

export const eventAuthRepository = {
  endRejectedSession(accessToken: string): Promise<void> {
    return createEventOpsClient({ getAuthToken: () => accessToken }).auth.logout().catch(() => undefined);
  },
  login(input: { email: string; password: string }): Promise<PrismAuthResponse> {
    return eventApi.auth.login(input);
  },

  setupTwoFactor(token: string): Promise<PrismTwoFactorSetup> {
    return eventApi.auth.setupTwoFactor(token);
  },

  developmentTwoFactorQr(token: string): Promise<PrismTwoFactorQr> {
    return eventApi.auth.developmentTwoFactorQr(token);
  },

  verifyTwoFactor(token: string, code: string, trustDevice = false): Promise<PrismSignInSession> {
    return eventApi.auth.verifyTwoFactor({ token, code, trustDevice });
  },

  requestPasswordReset(email: string) {
    return eventApi.auth.requestPasswordReset(email);
  },

  consumePasswordReset(input: { token: string; password: string }) {
    return eventApi.auth.consumePasswordReset(input.token, input.password);
  },

  activateAccount(input: ActivateAccountInput) {
    return eventApi.auth.activateAccount(input);
  },

  async cookieSession(): Promise<PrismSignInSession | null> {
    try {
      const me = await eventApi.auth.me();
      return {
        id: me.id,
        name: me.name,
        email: me.email,
        role: me.role,
        organization: me.organization,
        approvalStatus: "approved",
        accessToken: "",
        expiresAt: me.expiresAt,
        signedInAt: new Date().toISOString(),
        privacyNoticeRequired: me.privacyNoticeRequired,
      };
    } catch {
      return null;
    }
  },

  hasSignedInSession(): boolean {
    return readStoredEventSession() !== null;
  },

  acknowledgePrivacyNotice(): Promise<void> {
    return eventApi.auth.acknowledgePrivacyNotice({ version: PRISM_PRIVACY_NOTICE_VERSION });
  },

  persistSession(session: EventSession): void {
    saveEventSession(session);
  },
};
