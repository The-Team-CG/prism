import type { PrismAuthenticatedSession, PrismGuestEventPass } from "./event-ops.js";

export interface PrismGuestSession extends PrismGuestEventPass {
  openedAt: string;
  feedbackReceiptId?: string;
  checkInSentAt?: string;
  checkInName?: string;
}

export const PRISM_SESSION_STORAGE_KEYS = {
  client: "prism:client-session",
  event: "prism:event-command-session",
  supplier: "prism:supplier-session",
  guest: "prism:guest-session",
  guestCheckInRequest: "prism:guest-check-in-request",
  gameParticipant: "prism:game-participant-session",
  inquiryDraft: "prism:inquiry-draft",
  clientFilesLastSeen: "prism:client-files-last-seen",
  clientEventStageSeen: "prism:client-event-stage-seen",
  supplierPaymentsLastSeen: "prism:supplier-payments-last-seen",
  pmcmFinanceLastSeen: "prism:pmcm-finance-last-seen",
  twoStepSuggestionDismissed: "prism:two-step-suggestion-dismissed",
} as const;

export type PrismSessionStorageKey =
  (typeof PRISM_SESSION_STORAGE_KEYS)[keyof typeof PRISM_SESSION_STORAGE_KEYS];

export const PRISM_SESSION_COOKIE_NAMES = {
  client: "prism_client_session",
  event: "prism_event_session",
  supplier: "prism_supplier_session",
  guest: "prism_guest_session",
} as const;

export const PRISM_API_SESSION_COOKIE_NAMES = {
  client: "prism_api_client",
  supplier: "prism_api_supplier",
  event: "prism_api_event",
} as const;
export type PrismApiSessionPortal = keyof typeof PRISM_API_SESSION_COOKIE_NAMES;

export const PRISM_API_TRUSTED_DEVICE_COOKIE_NAME = "prism_api_trusted_device";

export const PRISM_OPEN_ENDED_SESSION_COOKIE_VALUE = "open-ended";

const SESSION_COOKIE_NAME_BY_STORAGE_KEY = new Map<string, string>([
  [PRISM_SESSION_STORAGE_KEYS.client, PRISM_SESSION_COOKIE_NAMES.client],
  [PRISM_SESSION_STORAGE_KEYS.event, PRISM_SESSION_COOKIE_NAMES.event],
  [PRISM_SESSION_STORAGE_KEYS.supplier, PRISM_SESSION_COOKIE_NAMES.supplier],
  [PRISM_SESSION_STORAGE_KEYS.guest, PRISM_SESSION_COOKIE_NAMES.guest],
]);

export interface PrismSessionStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PrismSessionStorageOptions {
  storage?: PrismSessionStorageAdapter;
}

function browserStorage() {
  const globalWithWindow = globalThis as typeof globalThis & {
    window?: { localStorage?: PrismSessionStorageAdapter };
  };
  return globalWithWindow.window?.localStorage;
}

function sessionStorageFrom(options?: PrismSessionStorageOptions) {
  return options?.storage ?? browserStorage();
}

function writeSessionCookie(name: string, value: string, maxAgeSeconds?: number) {
  const target = (globalThis as { document?: { cookie: string } }).document;
  if (!target) return;
  const secure = (globalThis as { location?: { protocol?: string } }).location?.protocol === "https:";
  const maxAge = maxAgeSeconds === undefined ? "" : `; Max-Age=${maxAgeSeconds}`;
  target.cookie = `${name}=${value}; Path=/; SameSite=Lax${maxAge}${secure ? "; Secure" : ""}`;
}

function mirrorSessionCookie(key: PrismSessionStorageKey, session: unknown) {
  const name = SESSION_COOKIE_NAME_BY_STORAGE_KEY.get(key);
  if (!name) return;
  if (session === undefined) {
    writeSessionCookie(name, "", 0);
    return;
  }
  if (key === PRISM_SESSION_STORAGE_KEYS.guest) {
    writeSessionCookie(name, PRISM_OPEN_ENDED_SESSION_COOKIE_VALUE);
    return;
  }
  const expiresAt = isRecord(session) ? session.expiresAt : undefined;
  const expiry = typeof expiresAt === "string" ? Date.parse(expiresAt) : Number.NaN;
  if (typeof expiresAt !== "string" || Number.isNaN(expiry)) {
    writeSessionCookie(name, "", 0);
    return;
  }
  writeSessionCookie(name, expiresAt, Math.floor((expiry - Date.now()) / 1000));
}

function isSessionCookieActiveFor(key: PrismSessionStorageKey) {
  const name = SESSION_COOKIE_NAME_BY_STORAGE_KEY.get(key);
  if (!name) return true;
  const cookies = (globalThis as { document?: { cookie: string } }).document?.cookie ?? "";
  const value = cookies.split("; ").find((entry) => entry.startsWith(`${name}=`))?.slice(name.length + 1);
  return isPrismSessionCookieActive(value, new Date());
}

export function isPrismSessionCookieActive(value: string | undefined, now: Date): boolean {
  if (!value) return false;
  if (value === PRISM_OPEN_ENDED_SESSION_COOKIE_VALUE) return true;
  const expiry = Date.parse(value);
  return !Number.isNaN(expiry) && expiry > now.getTime();
}

export function readPrismSession<TSession>(
  key: PrismSessionStorageKey,
  options: PrismSessionStorageOptions = {},
): TSession | null {
  const storage = sessionStorageFrom(options);
  if (!storage) return null;

  const raw = storage.getItem(key);
  if (!raw) return null;

  if (!isSessionCookieActiveFor(key)) {
    clearPrismSession(key, options);
    return null;
  }

  try {
    return JSON.parse(raw) as TSession;
  } catch {
    clearPrismSession(key, options);
    return null;
  }
}

export function savePrismSession<TSession>(
  key: PrismSessionStorageKey,
  session: TSession,
  options: Pick<PrismSessionStorageOptions, "storage"> = {},
) {
  const storage = sessionStorageFrom(options);
  if (!storage) return;
  storage.setItem(key, JSON.stringify(withoutCookieSessionToken(key, session)));
  mirrorSessionCookie(key, session);
}

const COOKIE_SESSION_KEYS = new Set<string>([PRISM_SESSION_STORAGE_KEYS.client, PRISM_SESSION_STORAGE_KEYS.supplier, PRISM_SESSION_STORAGE_KEYS.event]);

function withoutCookieSessionToken<TSession>(key: string, session: TSession): TSession {
  if (!COOKIE_SESSION_KEYS.has(key) || !isRecord(session) || !("accessToken" in session)) return session;
  const { accessToken: _token, ...rest } = session as Record<string, unknown>;
  return rest as TSession;
}

export function clearPrismSession(
  key: PrismSessionStorageKey,
  options: PrismSessionStorageOptions = {},
) {
  sessionStorageFrom(options)?.removeItem(key);
  mirrorSessionCookie(key, undefined);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const PRISM_AUTHENTICATED_SESSION_STRING_FIELDS = [
  "id",
  "name",
  "email",
  "role",
  "organization",
  "approvalStatus",
  "expiresAt",
  "signedInAt",
] as const;

function hasAuthenticatedSessionStrings(value: Record<string, unknown>) {
  return PRISM_AUTHENTICATED_SESSION_STRING_FIELDS.every((field) => typeof value[field] === "string");
}

function isUnexpired(expiresAt: string) {
  const expiry = Date.parse(expiresAt);
  return !Number.isNaN(expiry) && expiry > Date.now();
}

export type PrismStoredSession = Omit<PrismAuthenticatedSession, "accessToken">;

export function isPrismAuthenticatedSession(value: unknown): value is PrismStoredSession {
  if (!isRecord(value)) return false;
  if (!hasAuthenticatedSessionStrings(value)) return false;
  if ("accessToken" in value) return false;
  return isUnexpired(value.expiresAt as string);
}
