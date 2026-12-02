import { PRISM_SESSION_STORAGE_KEYS } from "@prism/types";

const KEY = PRISM_SESSION_STORAGE_KEYS.supplierPaymentsLastSeen;

function read(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export const supplierPaymentsLastSeenStore = {
  get(actorId: string): string | null {
    const value = read()[actorId];
    return typeof value === "string" ? value : null;
  },
  set(actorId: string, seenAt: string) {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify({ ...read(), [actorId]: seenAt }));
    } catch {
    }
  },
};
