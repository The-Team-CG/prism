import { supplierAuthRepository } from "../data/supplier-auth-repository";
import {
  loginSchema,
  parseContract,
  requestEmailSignInCodeSchema,
  verifyEmailSignInCodeSchema,
  privacyNoticePath,
  type PrismAuthenticatedSession,
  type PrismSignInSession,
} from "@prism/types";
import {
  approvalRequestPayload,
  isSupplierRole,
  mapWrongPortalMessage,
  resolvePostSignInPath,
} from "../model/supplier-sign-in-rules";
import type { SupplierSignInDraft } from "../model/supplier-sign-in-types";

export function loadExistingSupplierSession(): PrismAuthenticatedSession | null {
  return supplierAuthRepository.readSession();
}

export type SupplierSignInResult =
  | { session: PrismAuthenticatedSession; redirectTo: string }
  | { twoStepToken: string };

export function finishSignIn(session: PrismSignInSession, nextPath: string | null | undefined) {
  if (!isSupplierRole(session.role)) {
    void supplierAuthRepository.endRejectedSession(session.accessToken);
    throw new Error(mapWrongPortalMessage(session.role));
  }
  supplierAuthRepository.saveSession(session);
  const next = resolvePostSignInPath(nextPath);
  return { session, redirectTo: session.privacyNoticeRequired ? privacyNoticePath(next) : next };
}

export async function resumeSupplierCookieSession(nextPath: string | null | undefined): Promise<{ session: PrismAuthenticatedSession; redirectTo: string } | null> {
  if (supplierAuthRepository.hasSignedInSession()) return null;
  const session = await supplierAuthRepository.cookieSession();
  if (!session || !isSupplierRole(session.role)) return null;
  return finishSignIn(session, nextPath);
}

export async function signInSupplier(input: {
  draft: SupplierSignInDraft;
  nextPath?: string | null;
}): Promise<SupplierSignInResult> {
  const credentials = parseContract(loginSchema, input.draft, "Supplier sign-in");
  const authResponse = await supplierAuthRepository.login(credentials);
  if (!("kind" in authResponse)) return finishSignIn(authResponse, input.nextPath);
  if (authResponse.kind === "two_factor_setup_required") throw new Error(mapWrongPortalMessage("pmcm-admin"));
  return { twoStepToken: authResponse.token };
}

export async function requestSupplierEmailCode(email: string): Promise<void> {
  const input = parseContract(requestEmailSignInCodeSchema, { email }, "Sign-in code request");
  await supplierAuthRepository.requestEmailCode(input.email);
}

export async function signInSupplierWithEmailCode(input: { email: string; code: string; nextPath?: string | null }): Promise<SupplierSignInResult> {
  const parsed = parseContract(verifyEmailSignInCodeSchema, { email: input.email, code: input.code }, "Sign-in code");
  const authResponse = await supplierAuthRepository.verifyEmailCode(parsed.email, parsed.code);
  if (!("kind" in authResponse)) return finishSignIn(authResponse, input.nextPath);
  if (authResponse.kind === "two_factor_setup_required") throw new Error(mapWrongPortalMessage("pmcm-admin"));
  return { twoStepToken: authResponse.token };
}

export async function verifySupplierSignInCode(input: {
  token: string;
  code: string;
  nextPath?: string | null;
}): Promise<{ session: PrismAuthenticatedSession; redirectTo: string }> {
  return finishSignIn(await supplierAuthRepository.verifyTwoStep(input.token, input.code), input.nextPath);
}

export async function requestSupplierApproval(
  email: string,
  privacyConsentAccepted: boolean,
): Promise<void> {
  await supplierAuthRepository.requestApproval(
    approvalRequestPayload(email, privacyConsentAccepted),
  );
}
