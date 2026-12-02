import type {
  ChangeOwnPasswordInput,
  PrismOwnSignIn,
  PrismOwnSession,
  PrismOwnSessionsSignedOut,
  PrismOwnTwoFactorSetup,
  PrismEmailChangeConfirmed,
  PrismPendingEmailChange,
  RequestEmailChangeInput,
  UpdateOwnProfileInput,
  AcknowledgePrivacyNoticeInput,
  ActivateAccountInput,
  CreateAccountInvitationInput,
  LoginInput,
  PrismAccountActivationReceipt,
  PrismAccountInvitationOutcome,
  PrismApprovalRequest,
  PrismApprovalRequestReceipt,
  PrismAuthResponse,
  PrismAuthenticatedSession,
  PrismCurrentUser,
  PrismIdentityAccountSummary,
  PrismSignInSession,
  PrismTwoFactorSetup,
  PrismTwoFactorQr,
  RequestApprovalInput,
  VerifyTwoFactorInput,
  VerifyEmailSignInCodeInput,
  PrismInvitationPreview,
} from "@prism/types";

export interface EventOpsAuthContract {
  auth: {
    login(input: LoginInput): Promise<PrismAuthResponse>;
    requestApproval(input: RequestApprovalInput): Promise<PrismApprovalRequestReceipt>;
    logout(): Promise<void>;
    acknowledgePrivacyNotice(input: AcknowledgePrivacyNoticeInput): Promise<void>;
    me(): Promise<PrismCurrentUser>;
    updateMe(input: UpdateOwnProfileInput): Promise<PrismCurrentUser>;
    changeMyPassword(input: ChangeOwnPasswordInput): Promise<void>;
    mySignIns(): Promise<PrismOwnSignIn[]>;
    requestEmailChange(input: RequestEmailChangeInput): Promise<PrismPendingEmailChange>;
    cancelEmailChange(): Promise<void>;
    confirmEmailChange(token: string): Promise<PrismEmailChangeConfirmed>;
    startMyTwoFactor(password: string): Promise<PrismOwnTwoFactorSetup>;
    enableMyTwoFactor(code: string): Promise<{ backupCodes: string[] }>;
    regenerateMyBackupCodes(password: string): Promise<{ backupCodes: string[] }>;
    disableMyTwoFactor(password: string): Promise<void>;
    mySessions(): Promise<PrismOwnSession[]>;
    signOutSession(sessionId: string): Promise<void>;
    signOutOtherSessions(): Promise<PrismOwnSessionsSignedOut>;
    approvalRequests(): Promise<PrismApprovalRequest[]>;
    approveApprovalRequest(requestId: string): Promise<PrismApprovalRequest>;
    declineApprovalRequest(requestId: string): Promise<PrismApprovalRequest>;
    unlockUser(userId: string): Promise<PrismIdentityAccountSummary>;
    resetUserTwoFactor(userId: string): Promise<PrismIdentityAccountSummary>;
    setupTwoFactor(token: string): Promise<PrismTwoFactorSetup>;
    developmentTwoFactorQr(token: string): Promise<PrismTwoFactorQr>;
    verifyTwoFactor(input: VerifyTwoFactorInput): Promise<PrismSignInSession>;
    requestPasswordReset(
      email: string,
    ): Promise<{ message: string }>;
    requestEmailSignInCode(email: string): Promise<{ message: string }>;
    previewInvitation(token: string): Promise<PrismInvitationPreview>;
    confirmInvitation(token: string): Promise<PrismAuthResponse>;
    verifyEmailSignInCode(input: VerifyEmailSignInCodeInput): Promise<PrismAuthResponse>;
    consumePasswordReset(
      token: string,
      password: string,
    ): Promise<{ message: string }>;
    activateAccount(input: ActivateAccountInput): Promise<PrismAccountActivationReceipt>;
    inviteStaff(input: CreateAccountInvitationInput): Promise<PrismAccountInvitationOutcome>;
    resendAccountInvitation(userId: string): Promise<PrismAccountInvitationOutcome>;
  };
}
