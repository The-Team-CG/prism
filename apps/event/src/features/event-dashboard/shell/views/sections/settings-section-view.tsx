"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { isPmcmAdmin } from "@/app/lib/role-guards";
import { EventSettingsWorkspace } from "./event-settings-workspace";
import { EventModulesControl } from "@/features/event-settings/modules/views/event-modules-control";
import { useResource } from "@prism/portal-query";
import { ComplianceRulesSettings, complianceRuleCatalog } from "@/features/compliance/rules";
import { PlanningTemplatesSettings } from "@/features/planning/templates";
import { FileChecklistsSettings } from "@/features/files/checklists";
import { CanvaConnectionCard } from "@/features/event-settings/canva/views/canva-connection-card";
import { AssistantSettings } from "@/features/event-settings/assistant/views/assistant-settings";
import { AccountAdminPanel } from "@/features/audit/trail/views/account-admin-panel";
import { useAccountAdminViewModel } from "@/features/audit/trail/view-models/use-account-admin-view-model";
import { cx, useListFilter } from "@/features/pmcm-kit";
import { useEventDashboardLoadedRouteViewModel } from "../event-dashboard-route-context";

type SettingsTab = "rules" | "templates" | "people" | "integrations" | "assistant" | "event";

export function EventDashboardSettingsSectionView() {
  const {
    session,
    selectedEvent,
    reference,
    refresh,
    toggleClientEventDayView,
    setEventPrivacy,
    setEventModules,
    complianceRules,
    createComplianceRule,
    updateComplianceRule,
    busy,
  } = useEventDashboardLoadedRouteViewModel();
  const accounts = useAccountAdminViewModel({ onAccountsChanged: () => refresh() });
  const admin = isPmcmAdmin(session.role);
  const tabs = settingsTabs(admin, selectedEvent?.eventName);
  const [requested, setTab] = useListFilter("tab", tabs[0]?.id ?? "event");
  const tab = tabs.some((entry) => entry.id === requested) ? (requested as SettingsTab) : tabs[0]?.id;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Settings" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              aria-controls={`settings-panel-${entry.id}`}
              onClick={() => setTab(entry.id)}
              className={cx("max-w-56 truncate rounded-md px-3 py-1.5 text-sm transition-colors", tab === entry.id ? "bg-card font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <Link href="/dashboard/notifications#notification-settings" className="text-sm font-medium text-primary hover:underline">Notification settings</Link>
      </div>
      <section id={`settings-panel-${tab}`} role="tabpanel" className="space-y-5">
        <AdminSettingsPanel
          tab={tab}
          rules={<EventRulesPanel rules={complianceRules} busy={Boolean(busy)} onCreateRule={createComplianceRule} onUpdateRule={updateComplianceRule} />}
          people={<AccountAdminPanel users={reference.users} viewerRole={session.role} vm={accounts} />}
          event={selectedEvent ? { id: selectedEvent.id, eventName: selectedEvent.eventName } : null}
        />
        {tab === "event" && selectedEvent ? (
          <>
            <EventSettingsWorkspace
              session={session}
              selectedEvent={selectedEvent}
              onToggleClientEventDayView={toggleClientEventDayView}
              onSetEventPrivacy={setEventPrivacy}
            />
            {admin ? <EventModulesControl selectedEvent={selectedEvent} onSave={setEventModules} /> : null}
          </>
        ) : null}
      </section>
    </div>
  );
}

function AdminSettingsPanel({ tab, rules, people, event }: { tab: SettingsTab | undefined; rules: ReactNode; people: ReactNode; event: { id: string; eventName: string } | null }) {
  switch (tab) {
    case "rules":
      return rules;
    case "templates":
      return <><PlanningTemplatesSettings /><FileChecklistsSettings /></>;
    case "people":
      return people;
    case "integrations":
      return <CanvaConnectionCard />;
    case "assistant":
      return <AssistantSettings event={event} />;
    default:
      return null;
  }
}

function settingsTabs(admin: boolean, eventName: string | undefined): Array<{ id: SettingsTab; label: string }> {
  const tabs: Array<{ id: SettingsTab; label: string }> = admin
    ? [
        { id: "rules", label: "Event rules" },
        { id: "templates", label: "Templates" },
        { id: "people", label: "People and access" },
        { id: "integrations", label: "Integrations" },
        { id: "assistant", label: "Assistant" },
      ]
    : [];
  return eventName ? [...tabs, { id: "event", label: eventName }] : tabs;
}

function EventRulesPanel(props: Omit<ComponentProps<typeof ComplianceRulesSettings>, "catalog">) {
  const catalog = useResource(complianceRuleCatalog, "signed-in").data;
  return <ComplianceRulesSettings {...props} catalog={catalog} />;
}
