import type { PrismApprovalRequest, PrismEventDayStatusFeed, PrismEventStageChecklist, PrismGuestPrivacyClassification, PrismLiveOps, PrismPmcmEventWorkspace, PrismRegistrationPlatform } from "@prism/types";
import { eventApi, pmcmApi } from "@/lib/prism-api";
import { errorText } from "@prism/ui/error-text";

type TimedCache<T> = { value: T; loadedAt: number };
export type EventCommandData = {
  liveOps: PrismLiveOps | null;
  statusFeed: PrismEventDayStatusFeed | null;
  stageChecklist: PrismEventStageChecklist | null;
  registrationPlatform: PrismRegistrationPlatform | null;
  guestPrivacyClassification: PrismGuestPrivacyClassification | null;
};

export type EventCommandPart = "stage" | "liveOps" | "registration";

const EMPTY_COMMAND_DATA: EventCommandData = {
  liveOps: null, statusFeed: null, stageChecklist: null, registrationPlatform: null, guestPrivacyClassification: null,
};

export type EventCommandDataErrors = {
  liveOps?: string;
  statusFeed?: string;
  stageChecklist?: string;
  registrationPlatform?: string;
  guestPrivacyClassification?: string;
};

const EVENT_WORKSPACE_CACHE_MS = 20_000;
const APPROVAL_CACHE_MS = 30_000;

let approvalRequestsCache: TimedCache<PrismApprovalRequest[]> | null = null;
let approvalRequestsRequest: Promise<PrismApprovalRequest[]> | null = null;
type PartResult = { data: Partial<EventCommandData>; errors: EventCommandDataErrors };
const eventCommandPartCache = new Map<string, TimedCache<Partial<EventCommandData>>>();
const eventCommandPartRequests = new Map<string, Promise<PartResult>>();
const partKey = (eventId: string, part: EventCommandPart) => `${eventId}:${part}`;

function isFresh(loadedAt: number, ttl: number) {
  return Date.now() - loadedAt < ttl;
}

export const eventWorkspaceRepository = {
  loadWorkspace(eventId: string): Promise<PrismPmcmEventWorkspace> {
    return eventApi.pmcm.eventWorkspace(eventId);
  },

  loadLiveOps(eventId: string): Promise<PrismLiveOps> {
    return eventApi.liveOps.eventDayWorkspace(eventId);
  },

  loadStatusFeed(eventId: string): Promise<PrismEventDayStatusFeed> {
    return eventApi.lifecycle.eventDayStatusFeed(eventId);
  },

  getCachedApprovalRequests() {
    return approvalRequestsCache;
  },

  loadApprovalRequests(force = false): Promise<PrismApprovalRequest[]> {
    if (!force && approvalRequestsCache && isFresh(approvalRequestsCache.loadedAt, APPROVAL_CACHE_MS)) {
      return Promise.resolve(approvalRequestsCache.value);
    }
    if (!force && approvalRequestsRequest) return approvalRequestsRequest;

    approvalRequestsRequest = eventApi.auth.approvalRequests()
      .then((next) => {
        approvalRequestsCache = { value: next, loadedAt: Date.now() };
        return next;
      })
      .finally(() => {
        approvalRequestsRequest = null;
      });

    return approvalRequestsRequest;
  },

  getCachedEventCommandData(eventId: string, parts: readonly EventCommandPart[]): TimedCache<EventCommandData> | undefined {
    const all: EventCommandPart[] = ["stage", "liveOps", "registration"];
    const cachedParts = all.map((part) => eventCommandPartCache.get(partKey(eventId, part))).filter((entry) => entry !== undefined);
    if (cachedParts.length === 0) return undefined;
    const value = Object.assign({}, EMPTY_COMMAND_DATA, ...cachedParts.map((entry) => entry.value));
    const loadedAt = Math.min(...parts.map((part) => eventCommandPartCache.get(partKey(eventId, part))?.loadedAt ?? 0));
    return { value, loadedAt };
  },

  async loadEventCommandData(
    eventId: string,
    parts: readonly EventCommandPart[],
    force = false,
  ): Promise<{ data: EventCommandData; errors: EventCommandDataErrors }> {
    const results = await Promise.all(parts.map((part) => loadPart(eventId, part, force)));
    const cached = this.getCachedEventCommandData(eventId, parts)?.value ?? EMPTY_COMMAND_DATA;
    return {
      data: Object.assign({}, cached, ...results.map((result) => result.data)),
      errors: Object.assign({}, ...results.map((result) => result.errors)),
    };
  },
};

function settle<T>(errors: EventCommandDataErrors, label: keyof EventCommandDataErrors, promise: Promise<T>) {
  return promise.catch((err: unknown) => {
    errors[label] = errorText(err, "Couldn't load this part of the event. Refresh to try again.");
    return null;
  });
}

async function fetchPart(eventId: string, part: EventCommandPart): Promise<PartResult> {
  const errors: EventCommandDataErrors = {};
  if (part === "stage") {
    const stageChecklist = await settle(errors, "stageChecklist", pmcmApi.eventStage.checklist({ params: { eventId } }));
    return { data: { stageChecklist }, errors };
  }
  if (part === "liveOps") {
    const [liveOps, statusFeed] = await Promise.all([
      settle(errors, "liveOps", eventApi.liveOps.eventDayWorkspace(eventId)),
      settle(errors, "statusFeed", eventApi.lifecycle.eventDayStatusFeed(eventId)),
    ]);
    return { data: { liveOps, statusFeed }, errors };
  }
  const [registrationPlatform, guestPrivacyClassification] = await Promise.all([
    settle(errors, "registrationPlatform", eventApi.pmcm.registrationPlatform(eventId)),
    settle(errors, "guestPrivacyClassification", eventApi.guest.guestPrivacyClassification(eventId)),
  ]);
  return { data: { registrationPlatform, guestPrivacyClassification }, errors };
}

async function loadPart(eventId: string, part: EventCommandPart, force: boolean): Promise<PartResult> {
  const key = partKey(eventId, part);
  const cached = eventCommandPartCache.get(key);
  if (!force && cached && isFresh(cached.loadedAt, EVENT_WORKSPACE_CACHE_MS)) return { data: cached.value, errors: {} };
  const existing = eventCommandPartRequests.get(key);
  if (existing) return existing;
  const request = fetchPart(eventId, part).then((result) => {
    if (Object.keys(result.errors).length === 0) eventCommandPartCache.set(key, { value: result.data, loadedAt: Date.now() });
    return result;
  });
  eventCommandPartRequests.set(key, request);
  try {
    return await request;
  } finally {
    eventCommandPartRequests.delete(key);
  }
}
