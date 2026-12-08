import { PrismApiError } from "@prism/api-client";
import type { EventSession } from "@/app/lib/session";
import { errorText } from "@prism/ui/error-text";

export type ReadState<T> = {
  key: string;
  data: T | null;
  loading: boolean;
  error: string | null;
};

export const initialReadState = <T,>(): ReadState<T> => ({ key: "", data: null, loading: false, error: null });

export function actorKey(session: EventSession | null) {
  if (!session) return "";
  return `${session.id}:${session.sessionVersion ?? 0}:${session.signedInAt}`;
}

export function readError(error: unknown) {
  if (error instanceof PrismApiError && error.status === 404) return "Supplier not found.";
  return errorText(error, "Unable to load supplier data.");
}

export function isAuthorizationError(error: unknown): error is PrismApiError {
  return error instanceof PrismApiError && (error.status === 401 || error.status === 403);
}

export function privateRead<T>(state: ReadState<T>, key: string) {
  return state.key === key ? state : initialReadState<T>();
}

export const FRESH_FOR_MS = 30_000;
