"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { CheckCircle2, ChevronRight } from "lucide-react";
import { formatPortalDate } from "../format-date";
import { Button } from "../components/ui/button";
import { LoadingState } from "../components/ui/loading-state";
import { FileFilterBar, FileTable, type FileFilterOption } from "./file-library";
import { fileEventHref } from "./file-library-panel";


function ShowMore({ hidden, open, onToggle, noun }: { hidden: number; open: boolean; onToggle: () => void; noun: string }) {
  if (hidden <= 0) return null;
  return (
    <button type="button" className="w-full border-t border-border px-4 py-3 text-left text-sm font-semibold text-primary hover:bg-muted/50" onClick={onToggle}>
      {open ? "Show fewer" : `Show ${hidden} more ${noun}`}
    </button>
  );
}

export function FileStartNeeded({ id = "files-needed", title = "PMCM needs from you", count, loading = false, groups, shown = 2 }: {
  id?: string;
  title?: string;
  count: number;
  loading?: boolean;
  groups: ReactNode[];
  shown?: number;
}) {
  const [all, setAll] = useState(false);
  const hidden = groups.length - shown;
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id} className="flex items-baseline gap-2 text-base font-semibold text-foreground">{title}{count > 0 ? <span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span> : null}</h2>
      {loading ? <LoadingState label="Checking what PMCM asked for…" shape="list" rows={3} /> : null}
      {!loading && count === 0 ? <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="size-4" aria-hidden="true" />Nothing needed from you right now.</p> : null}
      {all ? groups : groups.slice(0, shown)}
      {hidden > 0 ? (
        <button type="button" className="justify-self-start text-sm font-semibold text-primary hover:underline" onClick={() => setAll((value) => !value)}>
          {all ? "Show fewer" : `Show ${hidden} more ${hidden === 1 ? "event" : "events"}`}
        </button>
      ) : null}
    </section>
  );
}

function FileStartFilters<Id extends string>({ title, filters, filter, onFilter, query, onQuery, searchLabel }: {
  title: string;
  filters?: ReadonlyArray<FileFilterOption<Id>>;
  filter?: Id;
  onFilter?: (id: Id) => void;
  query?: string;
  onQuery?: (query: string) => void;
  searchLabel?: string;
}) {
  if (!filters || filter === undefined || !onFilter || !onQuery) return null;
  return <FileFilterBar label={`${title} filters`} filters={filters} value={filter} onChange={onFilter} query={query ?? ""} onQuery={onQuery} searchLabel={searchLabel ?? `Search ${title.toLowerCase()}`} />;
}

export function FileStartList<Id extends string>({ id, title, aside, fromLabel = "Event", filters, filter, onFilter, query, onQuery, searchLabel, loading = false, empty, rows, shown = 8 }: {
  id: string;
  title: string;
  aside?: ReactNode;
  fromLabel?: string;
  filters?: ReadonlyArray<FileFilterOption<Id>>;
  filter?: Id;
  onFilter?: (id: Id) => void;
  query?: string;
  onQuery?: (query: string) => void;
  searchLabel?: string;
  loading?: boolean;
  empty: string;
  rows: ReactNode[];
  shown?: number;
}) {
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id={id} className="text-base font-semibold text-foreground">{title}</h2>
        {aside ? <span className="text-sm text-muted-foreground">{aside}</span> : null}
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <FileStartFilters title={title} filters={filters} filter={filter} onFilter={onFilter} query={query} onQuery={onQuery} searchLabel={searchLabel} />
        {loading ? <LoadingState label="Loading files…" shape="table" columns={4} rows={4} className="px-4 py-4" /> : null}
        {!loading && rows.length === 0 ? <FileStartEmpty empty={empty} narrowed={Boolean(query) || (filters !== undefined && filter !== filters[0]?.id)} onClear={() => { onQuery?.(""); if (filters?.[0]) onFilter?.(filters[0].id); }} /> : null}
        {rows.length > 0 ? <FileTable fromLabel={fromLabel}>{all ? rows : rows.slice(0, shown)}</FileTable> : null}
        <ShowMore hidden={rows.length - shown} open={all} onToggle={() => setAll((value) => !value)} noun="files" />
      </div>
    </section>
  );
}

function FileStartEmpty({ empty, narrowed, onClear }: { empty: string; narrowed: boolean; onClear: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted-foreground">
      <p>{empty}</p>
      {narrowed ? <Button type="button" variant="outline" size="sm" onClick={onClear}>Clear search</Button> : null}
    </div>
  );
}

export type FileStartEvent = { id: string; name: string; date: string | null; detail?: string };

export function FileEventList({ id = "files-by-event", title = "Every file, by event", events, onOpen, shown = 6 }: {
  id?: string;
  title?: string;
  events: FileStartEvent[];
  onOpen: (eventId: string) => void;
  shown?: number;
}) {
  const [all, setAll] = useState(false);
  if (events.length === 0) return null;
  const open = (eventId: string) => (click: MouseEvent<HTMLAnchorElement>) => {
    if (click.metaKey || click.ctrlKey || click.shiftKey || click.button !== 0) return;
    click.preventDefault();
    onOpen(eventId);
  };
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id} className="text-base font-semibold text-foreground">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <ul>
          {(all ? events : events.slice(0, shown)).map((event) => (
            <li key={event.id} className="border-b border-border last:border-b-0">
              <a href={fileEventHref(event.id)} onClick={open(event.id)} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{event.name}</span>
                  {event.detail ? <span className="block truncate text-xs text-muted-foreground">{event.detail}</span> : null}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{event.date ? formatPortalDate(event.date) : "Date to be set"}</span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </a>
            </li>
          ))}
        </ul>
        <ShowMore hidden={events.length - shown} open={all} onToggle={() => setAll((value) => !value)} noun="events" />
      </div>
    </section>
  );
}
