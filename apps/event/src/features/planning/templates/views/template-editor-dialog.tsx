"use client";

import { LayoutTemplate } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useResource } from "@prism/portal-query";
import type { PrismPlanningTemplate } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { FocusPage } from "@prism/ui/overlay";
import { Input } from "@prism/ui/components/input";
import { planningTemplate } from "../data/templates-repository";
import { draftFromItems, emptyDraft, type TemplateDraft } from "../model/template-draft";
import type { PlanningTemplatesViewModel } from "../view-models/use-planning-templates-view-model";
import { TemplateItemRows } from "./template-item-rows";
import { errorText } from "@prism/ui/error-text";
import { InlineError, ErrorState } from "@prism/ui/components/error-state";
import { RequirementMark, type FieldRequirement } from "@prism/ui/components/field";

function Frame({ vm, context, title, submitLabel, onSubmit, children }: {
  vm: PlanningTemplatesViewModel;
  context: string;
  title: string;
  submitLabel?: string;
  onSubmit?: () => void;
  children: ReactNode;
}) {
  return (
    <FocusPage icon={LayoutTemplate}
      open
      onClose={vm.closeDialog}
      title={title}
      context={context}
      primaryAction={onSubmit ? <Button type="button" disabled={vm.busy} onClick={onSubmit}>{vm.busy ? "Saving…" : submitLabel}</Button> : undefined}
    >
      {children}
      <InlineError message={vm.error} />
    </FocusPage>
  );
}

function Labelled({ label, requirement, hint, children }: { label: string; requirement: FieldRequirement; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-foreground">
      <span>{label}<RequirementMark requirement={requirement} /></span>
      {children}
      {hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

const TASKS_HINT = "Each task has an owner and falls a number of days before or after the event date. Applying the template to an event dates them from that event.";

function NewTemplate({ vm }: { vm: PlanningTemplatesViewModel }) {
  const [draft, setDraft] = useState<TemplateDraft>(emptyDraft);
  return (
    <Frame vm={vm} context="Tasks, dates and owners" title="New planning template" submitLabel="Create template" onSubmit={() => void vm.create(draft)}>
      <Labelled label="Name" requirement="required">
        <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Corporate event" />
      </Labelled>
      <Labelled label="Description" requirement="optional">
        <Input value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
      </Labelled>
      <p className="text-xs text-muted-foreground">{TASKS_HINT}</p>
      <TemplateItemRows items={draft.items} onChange={(items) => setDraft({ ...draft, items })} />
    </Frame>
  );
}

function EditForm({ vm, template }: { vm: PlanningTemplatesViewModel; template: PrismPlanningTemplate }) {
  const current = template.versions[0]!;
  const [draft, setDraft] = useState<TemplateDraft>(() => ({ name: template.name, description: template.description, changeNote: "", items: draftFromItems(current.items) }));
  return (
    <Frame
      vm={vm}
      context={`Version ${template.currentVersion} is current`}
      title={template.name}
      submitLabel={`Publish version ${template.currentVersion + 1}`}
      onSubmit={() => void vm.publish(template.id, draft)}
    >
      <p className="text-xs text-muted-foreground">
        Earlier versions stay exactly as published. An event keeps the tasks it already has until you apply the new version to it, and
        finished or edited tasks are never rewritten. {TASKS_HINT}
      </p>
      <Labelled label="What changed" requirement="optional">
        <Input value={draft.changeNote} onChange={(event) => setDraft({ ...draft, changeNote: event.target.value })} placeholder="Confirm the venue earlier" />
      </Labelled>
      <TemplateItemRows items={draft.items} onChange={(items) => setDraft({ ...draft, items })} />
    </Frame>
  );
}

function EditTemplate({ vm, templateId }: { vm: PlanningTemplatesViewModel; templateId: string }) {
  const loaded = useResource(planningTemplate, templateId);
  if (loaded.status === "ready") return <EditForm vm={vm} template={loaded.data} />;
  const body = loaded.status === "error"
    ? <ErrorState title="Couldn't load this template" description={errorText(loaded.error, "Try again in a moment.")} onRetry={loaded.retry} />
    : <LoadingState label="Loading the template…" shape="form" rows={3} />;
  return <Frame vm={vm} context="Planning template" title="Edit template">{body}</Frame>;
}

export function TemplateEditorDialog({ vm }: { vm: PlanningTemplatesViewModel }) {
  const { dialog } = vm;
  if (!dialog) return null;
  return dialog.kind === "new" ? <NewTemplate vm={vm} /> : <EditTemplate vm={vm} templateId={dialog.templateId} />;
}
