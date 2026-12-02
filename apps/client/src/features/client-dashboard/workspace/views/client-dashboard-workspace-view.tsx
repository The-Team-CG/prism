"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { PRISM_PRIVACY_NOTICE_VERSION, type CreatePrismInquiryInput, type FloorplanSceneDocument, type PrismEvent, type PrismFloorPlanDraft, type SubmitBriefingInput } from "@prism/types";
import { PrismDashboardShell } from "@prism/ui";
import { loadPreferencePlan, savePreferenceScene, type PreferencePlan } from "@/features/floorplan/preference-editor/data/preference-plan-repository";
import { createSceneSaver, type SceneSaver } from "@/features/floorplan/preference-editor/use-cases/scene-saver";
import { hasPreferenceLayout } from "@/features/floorplan/preference-editor/use-cases/open-preference-scene";
import type { ClientPlanLayout } from "@/features/floorplan/snapshot-project";
import { ClientEventSwitcher, ClientPhoneEventSwitcher } from "./sections/client-event-switcher";
import { ClientWrongPortalView } from "./sections/client-wrong-portal-view";
import { ClientDashboardLoadingShell } from "./sections/client-dashboard-loading-shell";
import { ClientFloorplanEditorScreen } from "./sections/client-floorplan-editor-screen";
import { ClientOfficialLayoutScreen } from "./sections/client-official-layout-screen";
import { ClientDashboardRouteBody } from "./sections/client-dashboard-route-body";
import { ClientAddendumDeepLink } from "../../addenda";
import { ClientWorkspaceBanners } from "./sections/client-event-header";
import { DashboardSessionSkeleton } from "./dashboard-tabs";
import {
  ClientWorkspaceProvider,
  type ClientRequestForm,
  type ClientWorkspaceValue,
  type PreferenceForm,
} from "../client-workspace-context";
import {
  FLOOR_PLAN_PREVIEW_CACHE_MS,
  draftIsOfficial,
  floorPlanPreviewCache,
  floorPlanPreviewCacheKey,
  isFresh,
  selectNextAction,
  type ClientDashboardAction,
} from "../model/client-dashboard-view-rules";
import {
  buildFloorPlanPreferencePayload,
  canEditClientFloorPlanPreference,
  preferenceFormFromDraft,
} from "../model/client-floorplan-preference-rules";
import { useClientUnreadMessages } from "../../messages/view-models/use-client-unread-messages";
import { unreadNavBadge } from "@prism/ui/chat";
import { unreadNoticeBadge } from "@prism/ui/notifications";
import { useClientUnreadNotices } from "../../notifications/view-models/use-client-unread-notices";
import { manilaDateKey } from "@prism/ui/format-date";
import { countNavBadge } from "@prism/ui/nav-badge";
import { overduePaymentCount } from "../../billing/model/client-billing-rules";
import {
  clientPortalSidebarItems,
  DETAIL_TAB_TO_ROUTE,
  AGREED_LABEL,
  clientEventActiveNavItem,
  ROUTE_TO_DETAIL_TAB,
  dashboardHref,
  clientEventWorkspaceAvailable,
  clientEventSidebarItems,
  clientOpenEventSidebarItems,
  openEventIdFromNavItem,
  clientSidebarLinkHref,
  findClientEventNavItem,
  CLIENT_ACCOUNT_MENU_ITEMS,
  CLIENT_EVENT_MOBILE_BAR,
  CLIENT_LIMITED_EVENT_MOBILE_BAR,
  CLIENT_PORTAL_MOBILE_BAR,
  findClientSidebarLink,
  portalViewFromLink,
  sidebarActiveItemId,
} from "../model/client-dashboard-navigation";
import {
  clientBreadcrumbTrail,
  clientShellLayout,
  clientShellDescription,
  clientShellTitle,
  isEventScopedClientRoute,
} from "../model/client-dashboard-shell-copy";
import {
  selectClientDashboardActions,
  selectClientEvents,
  selectEventDrafts,
  selectEventWorkspaceResources,
  selectOfficialDraft,
  selectPreferenceDrafts,
  selectSelectedClientEvent,
} from "../model/client-dashboard-selectors";
import {
  loadOfficialFloorPlan,
  signOutClientSession,
  submitClientInquiry,
  submitClientOcularVisit,
  submitClientBriefing,
  submitFloorPlanEditorScene,
  submitFloorPlanPreference,
} from "../use-cases/client-dashboard-actions";
import { useClientDashboardViewModel } from "../view-models/use-client-dashboard-view-model";
import type { ClientDashboardRoute, ClientPortalView, DetailTab } from "../model/client-dashboard-types";

export type { ClientDashboardRoute, ClientPortalView };

type Screen =
  | { name: "dashboard" }
  | { name: "editor"; event: PrismEvent; draft: PrismFloorPlanDraft; plan: PreferencePlan; officialScene: FloorplanSceneDocument | null; readOnly: boolean; saver: SceneSaver; openId: number }
  | { name: "official"; event: PrismEvent; draft: PrismFloorPlanDraft; layout: ClientPlanLayout };

const initialPreference: PreferenceForm = {
  name: "Client layout preference",
  seatingStyle: "Mixed banquet seating with VIP center aisle",
  stagePreference: "Main stage centered on the north wall",
  flowNotes: "Registration should stay near entry without blocking guest movement.",
  guestCount: 180,
  constraints: "Keep emergency exits visible\nLeave sponsor booth space near ingress",
  notes: "Client prefers a clean technology summit layout with clear photo wall access.",
};

const initialRequestForm: ClientRequestForm = {
  eventName: "",
  eventDate: "",
  eventType: "Corporate event",
  clientType: "Corporate",
  venueCity: "",
  budgetRange: "TBD / Flexible",
  message: "",
  privacyConsentAccepted: false,
};

const EVENT_PREFETCH_ROUTES = [
  "overview",
  "actions",
  "briefing",
  "proposal",
  "floorplan",
  "documents",
  "billing",
  "messages",
] as const satisfies ClientDashboardRoute[];

/** Screens that need the full width: a canvas, a calendar grid and the two-pane chat. Every other page keeps to a reading width. */
function disableEventNav(requiresEvent: boolean | undefined, hasEvent: boolean) {
  return Boolean(requiresEvent) && !hasEvent;
}

/** Overdue payments for the Billing badges: across events, and for the open event. */
function billingBadgeCounts(payments: Parameters<typeof overduePaymentCount>[0] | undefined, eventId: string | undefined) {
  if (!payments) return {};
  const today = manilaDateKey();
  return { overduePayments: overduePaymentCount(payments, today), eventOverduePayments: eventId ? overduePaymentCount(payments, today, eventId) : undefined };
}

/** What the client owes, for the Home and Planning badges: across events, and for the open event. */
function needsYouCounts(actionCenter: { items: Array<{ stage: string; eventId: string; kind: string }> } | null, eventId: string | undefined) {
  const own = (actionCenter?.items ?? []).filter((item) => item.stage === "needs_client");
  const ownEvent = eventId ? own.filter((item) => item.eventId === eventId) : undefined;
  return {
    needsYou: own.length,
    eventNeedsYou: ownEvent?.length,
    // A conforme or addendum waiting for the client's signature, for the Conforme (or Proposal & conforme) badge.
    eventSignaturesWaiting: ownEvent?.filter((item) => item.kind === "conforme" || item.kind === "addendum").length,
  };
}

function eventNavItemBadge<T extends { id: string; label: string }>(item: T, unreadMessages?: number, overduePayments?: number, needsYou?: number, signaturesWaiting?: number): T {
  if (item.id === "event-overview") return { ...item, ...countNavBadge(needsYou, "thing needs you", "things need you") };
  // Before the conforme it has its own entry; after, Proposal & conforme holds it and its addenda.
  if (item.id === "event-conforme" || (item.id === "event-proposal" && item.label === AGREED_LABEL)) return { ...item, ...countNavBadge(signaturesWaiting, "signature waits for you", "signatures wait for you") };
  if (item.id === "event-messages") return { ...item, ...unreadNavBadge(unreadMessages) };
  if (item.id === "event-billing") return { ...item, ...countNavBadge(overduePayments, "overdue payment") };
  return item;
}

function clientWorkspaceShellNavigation({ route, portalView, isEventScopedView, selectedEvent, events, unreadMessages, unreadNotices, eventUnreadMessages, overduePayments, eventOverduePayments, needsYou, eventNeedsYou, eventSignaturesWaiting }: {
  route: ClientDashboardRoute;
  portalView?: ClientPortalView;
  isEventScopedView: boolean;
  selectedEvent?: PrismEvent;
  events: PrismEvent[];
  unreadMessages?: number;
  unreadNotices?: number;
  eventUnreadMessages?: number;
  overduePayments?: number;
  eventOverduePayments?: number;
  needsYou?: number;
  eventNeedsYou?: number;
  eventSignaturesWaiting?: number;
}) {
  const shellNavItems = clientPortalSidebarItems(events.length).map((item) => ({
    ...item,
    ...(item.id === "client-dashboard" ? countNavBadge(needsYou, "thing needs you", "things need you") : {}),
    ...(item.id === "messages" ? unreadNavBadge(unreadMessages) : {}),
    ...(item.id === "notifications" ? unreadNoticeBadge(unreadNotices) : {}),
    ...(item.id === "billing-payments" ? countNavBadge(overduePayments, "overdue payment") : {}),
    href: clientSidebarLinkHref(item.id, selectedEvent?.id),
    disabled: disableEventNav(item.requiresEvent, clientEventWorkspaceAvailable(selectedEvent)),
    subItems: item.subItems?.map((subItem) => ({
      ...subItem,
      href: clientSidebarLinkHref(subItem.id, selectedEvent?.id),
      disabled: disableEventNav(subItem.requiresEvent, clientEventWorkspaceAvailable(selectedEvent)),
    })),
  }));
  const inEventWorkspace = isEventScopedView && Boolean(selectedEvent);
  return {
    inEventWorkspace,
    activeShellItemId: inEventWorkspace
      ? clientEventActiveNavItem(route, selectedEvent)
      : sidebarActiveItemId(route, isEventScopedView, portalView),
    sidebarNavItems: inEventWorkspace && selectedEvent
      ? clientEventSidebarItems(selectedEvent.id, selectedEvent).map((item) => eventNavItemBadge(item, eventUnreadMessages, eventOverduePayments, eventNeedsYou, eventSignaturesWaiting))
      : [...shellNavItems, ...clientOpenEventSidebarItems(events)],
  };
}

/** Inside an event the shell names it twice: the sidebar switch on wider screens, the top-bar switch on a phone. */
function clientEventChrome({ inEventWorkspace, selectedEvent, events, onSwitch, onAllEvents, onHome }: {
  inEventWorkspace: boolean;
  selectedEvent?: PrismEvent;
  events: PrismEvent[];
  onSwitch: (eventId: string) => void;
  onAllEvents: () => void;
  onHome: () => void;
}) {
  if (!inEventWorkspace) return { mobileBar: CLIENT_PORTAL_MOBILE_BAR };
  if (!selectedEvent) return { mobileBar: CLIENT_EVENT_MOBILE_BAR };
  const switcher = { events: events.filter((event) => !event.archived), selected: selectedEvent, onSwitch, onAllEvents };
  return {
    mobileBar: selectedEvent.clientPortalStatus === "limited" ? CLIENT_LIMITED_EVENT_MOBILE_BAR : CLIENT_EVENT_MOBILE_BAR,
    mobileTitle: <ClientPhoneEventSwitcher {...switcher} onHome={onHome} />,
    sidebarContext: <ClientEventSwitcher {...switcher} />,
  };
}

export function ClientDashboardWorkspaceView({
  route = "home",
  eventId,
  portalView,
}: {
  route?: ClientDashboardRoute;
  eventId?: string;
  portalView?: ClientPortalView;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { actionCenter, actionCenterLoadFailed, error, refresh, selectedEventId, session, setError, setSelectedEventId, state } = useClientDashboardViewModel({
    route,
    eventId,
    portalView,
  });
  // The account's Messages item counts every conversation; the event workspace's Messages item counts that event's.
  const unreadMessages = useClientUnreadMessages();
  const unreadNotices = useClientUnreadNotices();
  // Keyed on the route's event first, so the count starts before the workspace says which event is selected.
  const eventUnreadMessages = useClientUnreadMessages({ eventId: eventId ?? selectedEventId ?? undefined });
  const [screen, setScreen] = useState<Screen>({ name: "dashboard" });
  const [form, setForm] = useState<PreferenceForm>(initialPreference);
  const [requestForm, setRequestForm] = useState<ClientRequestForm>(initialRequestForm);
  const [eventSearch, setEventSearch] = useState("");
  const [officialLayout, setOfficialLayout] = useState<ClientPlanLayout | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const editorOpens = useRef(0);

  const events = useMemo(
    () => selectClientEvents(state, session, route === "summary" ? eventId : undefined),
    [eventId, route, session, state],
  );
  const selectedEvent = selectSelectedClientEvent(events, eventId, selectedEventId);
  const ocularVisit = selectedEvent
    ? state?.ocularVisits?.find((visit) => visit.eventId === selectedEvent.id) ?? null
    : null;
  const eventDrafts = useMemo(() => selectEventDrafts(state, selectedEvent), [selectedEvent, state]);
  const officialDraft = useMemo(() => selectOfficialDraft(eventDrafts), [eventDrafts]);
  const preferenceDrafts = useMemo(() => selectPreferenceDrafts(eventDrafts), [eventDrafts]);
  const preferenceDraft = preferenceDrafts[0];
  const { audit, billing, briefing, disputes, documents, notifications, payments } = selectEventWorkspaceResources(state, selectedEvent);
  // This is a persisted read model. A failed load must not fall back to
  // browser-clock-derived urgency from workspace data.
  const resolvedActionCenter = actionCenter;
  const clientActions = selectClientDashboardActions(resolvedActionCenter, selectedEvent?.id);
  const nextAction = selectNextAction(clientActions);
  const isEventScopedView = isEventScopedClientRoute(route, eventId);

  useEffect(() => {
    if (!selectedEvent) return;
    if (preferenceDraft?.status === "revision_requested") {
      const savedPreference = preferenceFormFromDraft(preferenceDraft);
      if (savedPreference) setForm(savedPreference);
      return;
    }
    if (!preferenceDraft) setForm(initialPreference);
  }, [preferenceDraft, selectedEvent]);

  useEffect(() => {
    if (route !== "floorplan" || !officialDraft || !selectedEvent) {
      setOfficialLayout(null);
      return;
    }

    let cancelled = false;
    const cacheKey = floorPlanPreviewCacheKey(selectedEvent.id, officialDraft);
    const cached = floorPlanPreviewCache.get(cacheKey);
    if (cached) {
      setOfficialLayout(cached.layout);
      if (isFresh(cached.loadedAt, FLOOR_PLAN_PREVIEW_CACHE_MS)) {
        return () => {
          cancelled = true;
        };
      }
    }

    loadOfficialFloorPlan(
      selectedEvent.id,
      officialDraft.id,
      officialDraft.status === "approved" ? "approved" : "submitted",
    )
      .then((layout) => {
        floorPlanPreviewCache.set(cacheKey, { layout, loadedAt: Date.now() });
        if (!cancelled) setOfficialLayout(layout);
      })
      .catch(() => {
        if (!cancelled) setOfficialLayout(null);
      });

    return () => {
      cancelled = true;
    };
  }, [
    officialDraft,
    route,
    selectedEvent,
    session,
  ]);

  useEffect(() => {
    if (!selectedEvent) return;
    router.prefetch("/dashboard");
    router.prefetch("/dashboard/request");
    router.prefetch("/dashboard/events");
    EVENT_PREFETCH_ROUTES.forEach((nextRoute) => {
      router.prefetch(dashboardHref(nextRoute, selectedEvent.id));
    });
  }, [router, selectedEvent]);

  /** A new preference starts from the official layout, when PMCM has one; a preference already saved opens as saved. */
  async function officialSceneForNewPreference(plan: PreferencePlan, eventId: string): Promise<FloorplanSceneDocument | null> {
    if (hasPreferenceLayout(plan.scene) || !officialDraft) return null;
    const layout = await loadOfficialFloorPlan(eventId, officialDraft.id, officialDraft.status === "approved" ? "approved" : "submitted");
    return layout.scene;
  }

  async function openFloorplanEditor(draft: PrismFloorPlanDraft, readOnly = false) {
    if (!selectedEvent) return;
    try {
      // The official plan is PMCM's: a client only ever sees it read-only.
      const locked = readOnly || draft.status === "approved" || draftIsOfficial(draft);
      if (locked && draftIsOfficial(draft)) {
        const layout = await loadOfficialFloorPlan(
          selectedEvent.id,
          draft.id,
          draft.status === "approved" ? "approved" : "submitted",
        );
        setScreen({ name: "official", event: selectedEvent, draft, layout });
        return;
      }
      const plan = await loadPreferencePlan(draft.floorPlanId);
      const officialScene = await officialSceneForNewPreference(plan, selectedEvent.id);
      editorOpens.current += 1;
      const saver = createSceneSaver({ planId: draft.floorPlanId, updatedAt: plan.updatedAt, save: savePreferenceScene });
      setScreen({ name: "editor", event: selectedEvent, draft, plan, officialScene, readOnly: locked, saver, openId: editorOpens.current });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open floorplan");
    }
  }

  async function submitEditorScene(scene: FloorplanSceneDocument) {
    if (screen.name !== "editor") return;
    await submitFloorPlanEditorScene(screen.event.id, screen.draft, scene);
    await refresh();
    setNotice("Your revised layout preference was returned to PMCM.");
    setScreen({ name: "dashboard" });
  }

  async function submitPreference(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!selectedEvent) return;
    if (!canEditClientFloorPlanPreference(preferenceDraft)) {
      setError("PMCM must reopen your layout preference before you can revise it.");
      return;
    }
    const isResubmission = Boolean(preferenceDraft);
    setBusy("layout-preference");
    setError(null);
    setNotice(null);
    try {
      await submitFloorPlanPreference(
        selectedEvent.id,
        buildFloorPlanPreferencePayload(form, { venue: selectedEvent.eventName }),
      );
      await refresh();
      setNotice(
        isResubmission
          ? "Your revised layout preference was returned to PMCM."
          : "Your layout preference was submitted to PMCM. You can revise it after PMCM reopens the request.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit layout preference");
    } finally {
      setBusy(null);
    }
  }

  async function submitOcularVisit(clientNote: string) {
    if (!selectedEvent) return;
    setBusy("ocular-visit");
    setError(null);
    setNotice(null);
    try {
      await submitClientOcularVisit(selectedEvent.id, {
        clientNote: clientNote.trim() || undefined,
      });
      await refresh();
      setNotice("Ocular visit requested. PMCM will coordinate scheduling.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to request an ocular visit");
    } finally {
      setBusy(null);
    }
  }

  async function submitBriefing(eventFor: string, input: SubmitBriefingInput) {
    if (!selectedEvent || selectedEvent.id !== eventFor) return;
    setBusy("briefing");
    setError(null);
    setNotice(null);
    try {
      await submitClientBriefing(eventFor, input);
      await refresh();
      setNotice("Your briefing was sent to PMCM and added to the event history.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit event briefing");
    } finally {
      setBusy(null);
    }
  }

  function navigateToEventRoute(next: DetailTab | ClientDashboardRoute, nextEventId = selectedEvent?.id) {
    const nextRoute = ROUTE_TO_DETAIL_TAB[next as ClientDashboardRoute]
      ? (next as ClientDashboardRoute)
      : DETAIL_TAB_TO_ROUTE[next as DetailTab];
    if (selectedEvent?.archived && nextEventId === selectedEvent.id && nextRoute !== "summary") {
      router.push(dashboardHref("summary", selectedEvent.id));
      return;
    }
    router.push(dashboardHref(nextRoute, nextEventId));
  }

  function runClientAction(action: ClientDashboardAction) {
    const addendumId = action.href ? new URL(action.href, "https://portal.invalid").searchParams.get("addendum") : null;
    if (addendumId && action.eventId === selectedEvent?.id && pathname.startsWith(`/dashboard/events/${action.eventId}/`)) {
      router.push(`${pathname}?addendum=${encodeURIComponent(addendumId)}`, { scroll: false });
      return;
    }
    if (action.href?.startsWith("/dashboard")) {
      router.push(action.href);
      return;
    }
    if (action.id === "layout-review" && officialDraft) {
      void openFloorplanEditor(officialDraft, officialDraft.status === "approved");
      return;
    }
    navigateToEventRoute(action.targetTab, action.eventId);
  }

  async function submitNewEventRequest(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!session) return;
    if (!requestForm.privacyConsentAccepted) {
      setError("Please accept the privacy notice before submitting your request.");
      return;
    }
    setBusy("event-request");
    setError(null);
    setNotice(null);
    try {
      const payload: CreatePrismInquiryInput = {
        clientName: session.name,
        companyName: session.organization,
        email: session.email,
        clientType: requestForm.clientType,
        eventType: requestForm.eventType,
        eventName: requestForm.eventName,
        eventDate: requestForm.eventDate,
        source: "Other",
        referralDetails: "Signed-in client request",
        message: [
          requestForm.message,
          requestForm.venueCity ? `Preferred venue/city: ${requestForm.venueCity}` : "",
          requestForm.budgetRange ? `Budget range: ${requestForm.budgetRange}` : "",
        ].filter(Boolean).join("\n\n"),
        privacyConsentAccepted: true,
        privacyNoticeVersion: PRISM_PRIVACY_NOTICE_VERSION,
        marketingConsentAccepted: false,
      };
      await submitClientInquiry(payload);
      setRequestForm(initialRequestForm);
      setNotice("New event request submitted. PMCM will review it before conforme and portal activation.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit event request");
    } finally {
      setBusy(null);
    }
  }

  const signOut = async () => {
    await signOutClientSession();
    router.replace("/sign-in");
  };

  if (!session) return <DashboardSessionSkeleton />;
  if (session.role !== "client") {
    return <ClientWrongPortalView session={session} onUseClientSignIn={() => router.replace("/sign-in?next=/dashboard")} />;
  }
  if (!state) {
    return (
      <ClientDashboardLoadingShell
        route={route}
        eventId={eventId}
        portalView={portalView}
        session={session}
        error={error}
        onNavSelect={(href) => router.push(href)}
        onSignOut={signOut}
      />
    );
  }
  if (screen.name === "official") {
    return (
      <ClientOfficialLayoutScreen
        event={screen.event}
        draft={screen.draft}
        layout={screen.layout}
        onBack={() => setScreen({ name: "dashboard" })}
      />
    );
  }
  if (screen.name === "editor") {
    return (
      <ClientFloorplanEditorScreen
        event={screen.event}
        draft={screen.draft}
        plan={screen.plan}
        officialScene={screen.officialScene}
        readOnly={screen.readOnly}
        saver={screen.saver}
        openId={screen.openId}
        onBack={() => setScreen({ name: "dashboard" })}
        onReload={() => void openFloorplanEditor(screen.draft, screen.readOnly)}
        onSubmit={submitEditorScene}
      />
    );
  }

  const { inEventWorkspace, activeShellItemId, sidebarNavItems } = clientWorkspaceShellNavigation({
    route, portalView, isEventScopedView, selectedEvent, events, unreadMessages, unreadNotices, eventUnreadMessages,
    ...billingBadgeCounts(state?.paymentMilestones, selectedEvent?.id),
    ...needsYouCounts(resolvedActionCenter, selectedEvent?.id),
  });

  function handleShellNavSelect(id: string) {
    const openEventId = openEventIdFromNavItem(id);
    if (openEventId) {
      router.push(dashboardHref("overview", openEventId));
      return;
    }
    const eventItem = findClientEventNavItem(id);
    if (eventItem) {
      navigateToEventRoute(eventItem.route);
      return;
    }
    const item = findClientSidebarLink(id);
    if (!item || disableEventNav(item.requiresEvent, clientEventWorkspaceAvailable(selectedEvent))) return;
    router.push(dashboardHref(item.route, item.eventScoped ? selectedEvent?.id : undefined, portalViewFromLink(item)));
  }

  const workspaceValue: ClientWorkspaceValue = {
    router,
    route,
    portalView,
    session,
    state,
    actionCenter: resolvedActionCenter,
    actionCenterLoadFailed,
    error,
    notice,
    busy,
    setError,
    setNotice,
    setBusy,
    refresh,
    events,
    selectedEvent,
    selectedEventId,
    setSelectedEventId,
    ocularVisit,
    submitOcularVisit,
    submitBriefing,
    eventDrafts,
    officialDraft,
    preferenceDrafts,
    audit,
    billing,
    briefing,
    disputes,
    documents,
    payments,
    clientActions,
    nextAction,
    form,
    setForm,
    requestForm,
    setRequestForm,
    eventSearch,
    setEventSearch,
    officialLayout,
    notifications,
    navigateToEventRoute,
    runClientAction,
    openFloorplanEditor,
    submitPreference,
    submitNewEventRequest,
    signOut,
    eventHeader: null,
    isEventScopedView,
  };

  const shellLayout = clientShellLayout({ isEventScopedView, route, hasEvent: Boolean(selectedEvent) });

  return (
    <ClientWorkspaceProvider value={workspaceValue}>
      <PrismDashboardShell
        portal="client"
        productLabel="P.R.I.S.M"
        roleLabel="Client Portal"
        title={clientShellTitle({ isEventScopedView, portalView, route })}
        description={clientShellDescription({ isEventScopedView, portalView, route, selectedEvent })}
        titleClassName={shellLayout.titleClassName}
        breadcrumb={clientBreadcrumbTrail({ isEventScopedView, portalView, route })}
        activeItemId={activeShellItemId}
        navItems={sidebarNavItems}
        onNavSelect={handleShellNavSelect}
        user={{
          name: session.name,
          detail: session.organization,
          initials: session.name.slice(0, 2).toUpperCase(),
        }}
        searchPlaceholder="Search events, documents, billing..."
        {...clientEventChrome({
          inEventWorkspace,
          selectedEvent,
          events,
          onSwitch: (eventId) => navigateToEventRoute(route, eventId),
          onAllEvents: () => router.push("/dashboard/events"),
          onHome: () => router.push("/dashboard"),
        })}
        accountMenuItems={CLIENT_ACCOUNT_MENU_ITEMS}
        onSignOut={signOut}
      >
        <div className={shellLayout.contentClassName}>
          <ClientWorkspaceBanners error={error} notice={notice} />
          <ClientDashboardRouteBody route={route} isEventScopedView={isEventScopedView} />
          {selectedEvent ? <ClientAddendumDeepLink eventId={selectedEvent.id} /> : null}
        </div>
      </PrismDashboardShell>
    </ClientWorkspaceProvider>
  );
}
