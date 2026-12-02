import { PrismApiError, createEventOpsClient } from "@prism/api-client";
import {
  PRISM_PRIVACY_NOTICE_VERSION,
  PRISM_SESSION_STORAGE_KEYS,
  readPrismSession,
  savePrismSession,
  isPrismAuthenticatedSession,
  type ActivateAccountInput,
  type PrismAuthenticatedSession,
  type PrismAuthResponse,
  type PrismInvitationPreview,
  type PrismSignInSession,
  type PrivacyConsentInput,
} from "@prism/types";
import { clientApi } from "@/lib/prism-api";

export type ClientAuthSession = PrismAuthenticatedSession;

export type ClientAccountActivationOutcome = { status: "activated" } | { status: "invalid_token" };

export const clientAuthRepository = {
  endRejectedSession(accessToken: string): Promise<void> {
    return createEventOpsClient({ getAuthToken: () => accessToken }).auth.logout().catch(() => undefined);
  },
  login(input: { email: string; password: string }): Promise<PrismAuthResponse> {
    return clientApi.auth.login(input);
  },

  requestEmailCode(email: string): Promise<{ message: string }> {
    return clientApi.auth.requestEmailSignInCode(email);
  },

  verifyEmailCode(email: string, code: string): Promise<PrismAuthResponse> {
    return clientApi.auth.verifyEmailSignInCode({ email, code });
  },

  verifyTwoStep(token: string, code: string): Promise<PrismSignInSession> {
    return clientApi.auth.verifyTwoFactor({ token, code });
  },

  async cookieSession(): Promise<PrismSignInSession | null> {
    try {
      const me = await clientApi.auth.me();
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
    return isPrismAuthenticatedSession(readPrismSession(PRISM_SESSION_STORAGE_KEYS.client));
  },

  acknowledgePrivacyNotice(): Promise<void> {
    return clientApi.auth.acknowledgePrivacyNotice({ version: PRISM_PRIVACY_NOTICE_VERSION });
  },

  saveClientSession(session: ClientAuthSession): void {
    savePrismSession(PRISM_SESSION_STORAGE_KEYS.client, session);
  },

  requestApproval(email: string, consent: PrivacyConsentInput) {
    return clientApi.auth.requestApproval({
      email,
      privacyConsentAccepted: consent.privacyConsentAccepted,
      privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
      marketingConsentAccepted: Boolean(consent.marketingConsentAccepted),
    });
  },

  requestPasswordReset(email: string) {
    return clientApi.auth.requestPasswordReset(email);
  },

  consumePasswordReset(input: { token: string; password: string }) {
    return clientApi.auth.consumePasswordReset(input.token, input.password);
  },

  previewInvitation(token: string): Promise<PrismInvitationPreview | null> {
    return clientApi.auth.previewInvitation(token).catch((error: unknown) => {
      if (error instanceof PrismApiError && error.status === 400) return null;
      throw error;
    });
  },

  confirmInvitation(token: string): Promise<PrismAuthResponse> {
    return clientApi.auth.confirmInvitation(token);
  },

  activateAccount(input: ActivateAccountInput): Promise<ClientAccountActivationOutcome> {
    return clientApi.auth.activateAccount(input).then(
      () => ({ status: "activated" as const }),
      (error: unknown) => {
        if (error instanceof PrismApiError && error.status === 400) return { status: "invalid_token" as const };
        throw error;
      },
    );
  },
};
