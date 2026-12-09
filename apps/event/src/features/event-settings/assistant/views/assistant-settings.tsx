"use client";

import { Check, Pause, ShieldCheck, Sparkles, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { Progress } from "@prism/ui/components/progress";
import { Switch } from "@prism/ui/components/switch";
import { LoadingState } from "@prism/ui/components/loading-state";
import { useAssistantSettingsViewModel } from "../view-models/use-assistant-settings-view-model";

const PEOPLE_ONLY = ["Payments", "Discounts and waivers", "Signing the conforme", "Accepting or declining inquiries", "Approving floor plans", "Lowering a risk level"];
const WHO_SAYS_YES: Record<string, string> = { "pmcm-admin": "PMCM admin", coordinator: "Coordinator at the event" };

function Group({ icon, tone, title, description, aside, children }: { icon: ReactNode; tone: string; title: string; description: string; aside?: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card">
      <header className="flex items-center gap-3 px-4 pt-4 pb-3">
        <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}>{icon}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {aside ? <span className="text-xs text-muted-foreground">{aside}</span> : null}
      </header>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

export function AssistantSettings({ event }: { event?: { id: string; eventName: string } | null }) {
  const vm = useAssistantSettingsViewModel();
  if (vm.loading) return <LoadingState label="Loading assistant settings…" shape="list" />;
  const paused = event ? vm.pausedEventIds.has(event.id) : false;
  return (
    <div className="grid gap-4">
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-card p-4">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Sparkles className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-semibold text-foreground">P.R.I.S.M assistant</h2>
          <p className="text-sm text-muted-foreground">Spots problems, suggests what to do, and handles small, safe jobs for you. Everything it does on its own shows under &quot;Done for you today&quot; in the Inbox.</p>
        </div>
        <div className="grid justify-items-end gap-2">
          <label className="flex items-center gap-2 text-sm font-semibold text-foreground">
            Small jobs on its own
            <Switch checked={vm.standardChanges} disabled={vm.saving} onCheckedChange={(value) => void vm.setStandardChanges(value)} aria-label="Small jobs on its own" />
          </label>
          {event ? (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <Pause aria-hidden className="size-3.5" />Pause for {event.eventName}
              <Switch checked={paused} disabled={vm.saving} onCheckedChange={(value) => void vm.setEventPaused(event.id, value)} aria-label={`Pause P.R.I.S.M for ${event.eventName}`} />
            </label>
          ) : null}
        </div>
      </section>
      {vm.error ? <p role="alert" className="rounded-lg bg-attention-soft p-3 text-sm text-attention">{vm.error}</p> : null}

      <Group icon={<Check className="size-4" />} tone="bg-success-soft text-success" title="Does it for you" description="Small jobs. While the switch above is off, these ask first instead." aside="Ask me first">
        {vm.doesItForYou.map((job) => (
          <div key={job.kind} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-foreground">{job.description}</p>
              <p className="text-xs tabular-nums text-muted-foreground">
                {job.doneOnItsOwn === null ? `Up to ${job.dailyCap} a day` : `${job.doneOnItsOwn} of ${job.dailyCap} in the last 24 hours${job.doneOnItsOwn >= job.dailyCap ? ", so the rest ask first" : ""}`}
              </p>
              {job.doneOnItsOwn === null ? null : <Progress value={Math.min(100, (job.doneOnItsOwn / job.dailyCap) * 100)} className="mt-1.5 h-1.5 max-w-48" aria-label={`${job.doneOnItsOwn} of ${job.dailyCap} in the last 24 hours`} />}
            </div>
            <Switch checked={job.askFirst} disabled={vm.saving} onCheckedChange={(value) => void vm.setAskFirst(job.kind, value)} aria-label={`Ask me first: ${job.description}`} />
          </div>
        ))}
      </Group>

      <Group icon={<UsersRound className="size-4" />} tone="bg-info-soft text-info" title="Asks first" description="Bigger steps. Nothing happens until someone says yes." aside="Who says yes">
        {vm.asksFirst.map((job) => (
          <div key={job.kind} className="flex items-center gap-3 px-4 py-3">
            <p className="min-w-0 flex-1 text-sm text-foreground">{job.description}</p>
            <span className="text-xs whitespace-nowrap text-muted-foreground">{WHO_SAYS_YES[job.ownerRole] ?? job.ownerRole}</span>
          </div>
        ))}
      </Group>

      <Group icon={<ShieldCheck className="size-4" />} tone="bg-muted text-muted-foreground" title="Only people do these" description="P.R.I.S.M can remind you, but never does them.">
        <div className="flex flex-wrap gap-1.5 px-4 pt-1 pb-4">
          {PEOPLE_ONLY.map((item) => <span key={item} className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground">{item}</span>)}
        </div>
      </Group>
      <p className="text-xs text-muted-foreground">You can always make P.R.I.S.M more careful here. Letting it do more needs a reviewed update to the system.</p>
    </div>
  );
}
