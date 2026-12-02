import type { ChangeOwnPasswordInput, PrismCurrentUser, PrismOwnSession, PrismOwnSignIn, UpdateOwnProfileInput } from "@prism/types";
import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

export const eventCurrentUserResource = defineResource<void, PrismCurrentUser>({
  name: "event.current-user",
  fetch: () => eventApi.auth.me(),
});

export const eventOwnSignInsResource = defineResource<void, PrismOwnSignIn[]>({
  name: "event.own-sign-ins",
  fetch: () => eventApi.auth.mySignIns(),
});

export const eventOwnSessionsResource = defineResource<void, PrismOwnSession[]>({
  name: "event.own-sessions",
  fetch: () => eventApi.auth.mySessions(),
});

export const eventAccountRepository = {
  requestEmailChange: (input: { newEmail: string; password: string }) => eventApi.auth.requestEmailChange(input),
  cancelEmailChange: () => eventApi.auth.cancelEmailChange(),
  startTwoStep: (password: string) => eventApi.auth.startMyTwoFactor(password),
  enableTwoStep: (code: string) => eventApi.auth.enableMyTwoFactor(code),
  makeBackupCodes: (password: string) => eventApi.auth.regenerateMyBackupCodes(password),
  disableTwoStep: (password: string) => eventApi.auth.disableMyTwoFactor(password),
  signOutSession: (sessionId: string) => eventApi.auth.signOutSession(sessionId),
  signOutOtherSessions: () => eventApi.auth.signOutOtherSessions(),
  updateName: (input: UpdateOwnProfileInput) => eventApi.auth.updateMe(input),
  changePassword: (input: ChangeOwnPasswordInput) => eventApi.auth.changeMyPassword(input),
};
