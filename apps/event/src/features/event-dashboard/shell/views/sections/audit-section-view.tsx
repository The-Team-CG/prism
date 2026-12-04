"use client";

import { AuditTrailPanel } from "@/features/audit/trail";
import { AssistantReport } from "@/features/audit/assistant-report/views/assistant-report";
import { cx, useListFilter } from "@/features/pmcm-kit";

const AUDIT_TABS = [
  { id: "activity", label: "Activity" },
  { id: "assistant", label: "Assistant report" },
] as const;

export function EventDashboardAuditSectionView() {
  const [requested, setTab] = useListFilter("tab", "activity");
  const tab = AUDIT_TABS.some((entry) => entry.id === requested) ? requested : "activity";
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Audit" className="flex w-fit flex-wrap gap-1 rounded-lg bg-muted p-1">
        {AUDIT_TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={cx("rounded-md px-3 py-1.5 text-sm transition-colors", tab === entry.id ? "bg-card font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <section role="tabpanel" aria-label={tab === "assistant" ? "Assistant report" : "Activity"}>
        {tab === "assistant" ? <AssistantReport /> : <AuditTrailPanel />}
      </section>
    </div>
  );
}
