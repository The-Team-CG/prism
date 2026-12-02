import { clientAuthRepository } from "../data/client-auth-repository";
import {
  frontDoorPortalSignInUrl,
  isClientRole,
  mapSignInError,
  mapSignInFailure,
  portalMessage,
  resolvePostSignInPath,
} from "../model/sign-in-rules";
import type { SignInDraft } from "../model/sign-in-types";
import { privacyNoticePath, requestEmailSignInCodeSchema, type PrismSignInSession, type PrismUser } from "@prism/types";
import { signInCodeProblem } from "@prism/ui/sign-in-code-step";

export type SignInResult =
  | { kind: "signed_in"; session: PrismUser & { signedInAt: string }; redirectTo: string }
  | { kind: "two_step"; token: string }
  | { kind: "error"; error: string; restart?: boolean };

export function finishSignIn(session: PrismSignInSession, nextPath: string | null | undefined): SignInResult {
  if (!isClientRole(session.role)) {
    void clientAuthRepository.endRejectedSession(session.accessToken);
    return { kind: "error", error: portalMessage(session.role), restart: true };
  }
  clientAuthRepository.saveClientSession(session);
  const next = resolvePostSignInPath(nextPath);
  return { kind: "signed_in", session, redirectTo: session.privacyNoticeRequired ? privacyNoticePath(next) : next };
}

export type FinishSignIn = (session: PrismSignInSession, nextPath: string | null | undefined) => SignInResult;

export function finishFrontDoorSignIn(session: PrismSignInSession, nextPath: string | null | undefined): SignInResult {
  if (isClientRole(session.role)) return finishSignIn(session, nextPath);
  const portalSignIn = frontDoorPortalSignInUrl(session.role);
  if (!portalSignIn) {
    void clientAuthRepository.endRejectedSession(session.accessToken);
    return { kind: "error", error: portalMessage(session.role), restart: true };
  }
  return { kind: "signed_in", session, redirectTo: portalSignIn };
}

export async function resumeClientCookieSession(nextPath: string | null | undefined): Promise<SignInResult | null> {
  if (clientAuthRepository.hasSignedInSession()) return null;
  const session = await clientAuthRepository.cookieSession();
  if (!session || !isClientRole(session.role)) return null;
  return finishSignIn(session, nextPath);
}

export async function signInClient(input: {
  draft: SignInDraft;
  nextPath?: string | null;
  finish?: FinishSignIn;
}): Promise<SignInResult> {
  const finish = input.finish ?? finishSignIn;
  try {
    const response = await clientAuthRepository.login(input.draft);
    if (!("kind" in response)) return finish(response, input.nextPath);
    if (response.kind === "two_factor_setup_required") return { kind: "error", error: portalMessage("pmcm-admin") };
    return { kind: "two_step", token: response.token };
  } catch (err) {
    return { kind: "error", error: mapSignInFailure({ message: mapSignInError(err) }) };
  }
}

export async function requestClientEmailCode(email: string): Promise<{ kind: "sent" } | { kind: "error"; error: string }> {
  const parsed = requestEmailSignInCodeSchema.safeParse({ email });
  if (!parsed.success) return { kind: "error", error: "Enter the email address PMCM has for you." };
  try {
    await clientAuthRepository.requestEmailCode(parsed.data.email);
    return { kind: "sent" };
  } catch (err) {
    return { kind: "error", error: mapSignInFailure({ message: mapSignInError(err) }) };
  }
}

export async function signInClientWithEmailCode(input: { email: string; code: string; nextPath?: string | null; finish?: FinishSignIn }): Promise<SignInResult> {
  const finish = input.finish ?? finishSignIn;
  try {
    const response = await clientAuthRepository.verifyEmailCode(input.email, input.code);
    if (!("kind" in response)) return finish(response, input.nextPath);
    if (response.kind === "two_factor_setup_required") return { kind: "error", error: portalMessage("pmcm-admin") };
    return { kind: "two_step", token: response.token };
  } catch (err) {
    return { kind: "error", error: mapSignInError(err) };
  }
}

export async function verifyClientSignInCode(input: {
  token: string;
  code: string;
  nextPath?: string | null;
  finish?: FinishSignIn;
}): Promise<SignInResult> {
  const finish = input.finish ?? finishSignIn;
  try {
    return finish(await clientAuthRepository.verifyTwoStep(input.token, input.code), input.nextPath);
  } catch (err) {
    const problem = signInCodeProblem(mapSignInError(err));
    return { kind: "error", error: problem.text, restart: problem.restart };
  }
}
