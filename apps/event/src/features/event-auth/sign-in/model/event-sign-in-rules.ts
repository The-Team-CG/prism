import { portalUrlFor, safeNextPath } from "@prism/types";
import { portalUrlsFromEnvironment } from "@/lib/portal-urls";
import { errorText } from "@prism/ui/error-text";

export type EventPortalRole = "pmcm-admin" | "coordinator" | "client" | "supplier" | string;

export function isEventPortalRole(role: EventPortalRole): boolean {
  return role === "pmcm-admin" || role === "coordinator";
}

export function eventRoleRejectionMessage(role: EventPortalRole, env: Record<string, string | undefined> = portalUrlsFromEnvironment()): string {
  if (role === "client") {
    return `Client accounts sign in through the client portal at ${portalUrlFor("client", env)}.`;
  }
  if (role === "supplier") {
    return `Supplier accounts sign in through the supplier portal at ${portalUrlFor("supplier", env)}.`;
  }
  return "Only PMCM admin and coordinator accounts can use the event portal.";
}

export function resolveEventPostSignInPath(nextParam: string | null | undefined, role?: EventPortalRole): string {
  return safeNextPath(nextParam, role === "coordinator" ? "/coordinator" : "/dashboard");
}

export function isSignInDraftValid(email: string, password: string): boolean {
  return email.trim().length > 0 && password.length > 0;
}

export function mapSignInError(error: unknown): string {
  return errorText(error, "Sign in failed. Try again.");
}
