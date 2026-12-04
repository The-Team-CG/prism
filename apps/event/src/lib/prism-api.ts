import {
  createEventOpsClient,
  enablePrismSessionCookies,
  createCoordinatorClient,
  createPmcmClient,
  resolvePrismApiOrigin,
  prismRequest,
  type PrismRequestInit,
} from "@prism/api-client";
import { PRISM_SESSION_STORAGE_KEYS, clearPrismSession, privacyNoticePath } from "@prism/types";
import { portalAppPath, portalHref } from "@prism/ui/portal-path";

enablePrismSessionCookies();

function expireEventSession() {
  if (typeof window === "undefined") return;
  clearPrismSession(PRISM_SESSION_STORAGE_KEYS.event);
  if (window.location.pathname.endsWith("/sign-in")) return;
  const next = `${portalAppPath(window.location.pathname)}${window.location.search}`;
  window.location.assign(portalHref(`/sign-in?next=${encodeURIComponent(next)}`));
}

function showEventPrivacyNotice() {
  if (typeof window === "undefined") return;
  const appPath = portalAppPath(window.location.pathname);
  if (appPath === "/privacy") return;
  window.location.assign(portalHref(privacyNoticePath(`${appPath}${window.location.search}`)));
}

export const eventApi = createEventOpsClient({
  onUnauthorized: expireEventSession,
  onPrivacyNoticeRequired: showEventPrivacyNotice,
});

export const pmcmApi = createPmcmClient({
  onUnauthorized: expireEventSession,
  onPrivacyNoticeRequired: showEventPrivacyNotice,
});

export const coordinatorApi = createCoordinatorClient({
  onUnauthorized: expireEventSession,
  onPrivacyNoticeRequired: showEventPrivacyNotice,
});

export function apiUrl(path: string) {
  if (!path) return "#";
  return path.startsWith("http") ? path : `${resolvePrismApiOrigin()}${path}`;
}

export function eventApiRequest<T>(path: string, init: PrismRequestInit = {}) {
  return prismRequest<T>(path, {
    ...init,
    baseUrl: init.baseUrl ?? resolvePrismApiOrigin(),
    authToken: init.authToken,
    onUnauthorized: init.onUnauthorized ?? expireEventSession,
    onPrivacyNoticeRequired: init.onPrivacyNoticeRequired ?? showEventPrivacyNotice,
  });
}
