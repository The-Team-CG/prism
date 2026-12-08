"use client";

import type { FormEvent } from "react";
import { Lightbulb } from "lucide-react";
import { formatPortalDate } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { LoadingState } from "@prism/ui/components/loading-state";
import { EVENT_CATEGORY_LABELS, lessonSnippetParts, type EventCategory, type PrismLesson } from "@prism/types";
import { cx } from "@/features/pmcm-kit";
import { useLessonsViewModel } from "../view-models/use-lessons-view-model";

const CATEGORY_FILTERS: Array<{ id: EventCategory | null; label: string }> = [
  { id: null, label: "All events" },
  ...(Object.keys(EVENT_CATEGORY_LABELS) as EventCategory[]).map((id) => ({ id, label: EVENT_CATEGORY_LABELS[id] })),
];

function Snippet({ text }: { text: string }) {
  return (
    <p className="text-sm text-foreground">
      {lessonSnippetParts(text).map((part, index) => (part.match ? <mark key={index} className="rounded bg-primary-soft px-0.5 text-foreground">{part.text}</mark> : <span key={index}>{part.text}</span>))}
    </p>
  );
}

export function LessonCard({ lesson }: { lesson: PrismLesson }) {
  return (
    <li className="grid gap-1.5 px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-foreground">{lesson.eventName}</span>
        <span className="text-xs text-muted-foreground">{EVENT_CATEGORY_LABELS[lesson.category]} · {formatPortalDate(lesson.eventDate)}</span>
      </div>
      {lesson.snippet ? <Snippet text={lesson.snippet} /> : <p className="text-sm text-foreground">{lesson.summary}</p>}
      {lesson.highlights.length ? <p className="text-xs text-muted-foreground">Went well: {lesson.highlights.join(" · ")}</p> : null}
      {lesson.risks.length ? <p className="text-xs text-muted-foreground">Watch for: {lesson.risks.join(" · ")}</p> : null}
    </li>
  );
}

export function LessonsView() {
  const vm = useLessonsViewModel();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    vm.search();
  };
  return (
    <section className="rounded-lg border border-border bg-card" aria-labelledby="lessons-title">
      <div className="border-b border-border px-6 py-4">
        <div className="flex items-center gap-2">
          <Lightbulb className="size-4 text-primary" />
          <h2 id="lessons-title" className="text-sm font-semibold text-foreground">Lessons from past events</h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Search what past events taught the team: their post-event reports, issues and feedback.</p>
      </div>
      <div className="grid gap-4 px-6 py-5">
        <form onSubmit={submit} className="flex flex-wrap gap-2">
          <input
            aria-label="Search lessons"
            placeholder="For example: registration, rain, catering"
            value={vm.draft}
            maxLength={200}
            onChange={(event) => vm.setDraft(event.target.value)}
            className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          />
          <Button type="submit" className="h-9 rounded-lg font-semibold">Search</Button>
        </form>
        <div role="group" aria-label="Kind of event" className="flex flex-wrap gap-0.5 rounded-lg bg-muted p-1">
          {CATEGORY_FILTERS.map((option) => (
            <button key={option.label} type="button" aria-pressed={vm.category === option.id} onClick={() => vm.setCategory(option.id)}
              className={cx("rounded-md px-3 py-1 text-xs font-semibold", vm.category === option.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {option.label}
            </button>
          ))}
        </div>
        {vm.loading ? <LoadingState label="Looking through past events…" shape="list" rows={3} /> : null}
        {vm.error ? <p role="alert" className="rounded-lg bg-attention-soft p-3 text-sm text-attention">{vm.error}</p> : null}
        {!vm.loading && !vm.error && vm.lessons.length === 0 ? (
          <p className="text-sm text-muted-foreground">{vm.searched ? `No past events mention "${vm.searched}".` : "Lessons appear here once events are closed and their report is saved."}</p>
        ) : null}
        {vm.lessons.length ? <ul className="divide-y divide-border rounded-lg border border-border">{vm.lessons.map((lesson) => <LessonCard key={lesson.eventId} lesson={lesson} />)}</ul> : null}
      </div>
    </section>
  );
}
