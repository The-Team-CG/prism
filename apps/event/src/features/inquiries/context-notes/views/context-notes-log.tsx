"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { createInquiryContextNoteSchema, INQUIRY_CONTEXT_NOTE_KINDS, INQUIRY_CONTEXT_NOTE_LABELS, parseContract, type PrismInquiryContextNote } from "@prism/types";
import { useResource } from "@prism/portal-query";
import { contextNotesRepository } from "../data/context-notes-repository";
import { eventPreConformeContext } from "../data/context-notes-resources";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { LoadingState } from "@prism/ui/components/loading-state";
import { errorText } from "@prism/ui/error-text";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";
import { DatePicker } from "@prism/ui/components/date-picker";

type Kind = (typeof INQUIRY_CONTEXT_NOTE_KINDS)[number];
const field = "mt-1 block w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm";

export function ContextNoteList({ notes }: { notes: PrismInquiryContextNote[] }) {
  if (notes.length === 0) return <p className="text-muted-foreground">No pre-conforme notes.</p>;
  return (
    <ul className="space-y-1">
      {notes.map((note) => (
        <li key={note.id}><span className="font-semibold">{INQUIRY_CONTEXT_NOTE_LABELS[note.kind]}</span>{note.followUpAt ? ` (due ${formatPortalDateTime(note.followUpAt)})` : ""}: {note.body} <span className="text-muted-foreground">· {note.createdBy}</span></li>
      ))}
    </ul>
  );
}

export function ContextNotesLog({ inquiryId }: { inquiryId: string }) {
  const [notes, setNotes] = useState<PrismInquiryContextNote[]>([]);
  const [kind, setKind] = useState<Kind>("discussion");
  const [body, setBody] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const load = useCallback(async () => {
    let next: PrismInquiryContextNote[] = [];
    try { next = await contextNotesRepository.list(inquiryId); } catch { }
    if (mounted.current) setNotes(next);
  }, [inquiryId]);
  useEffect(() => { void load(); }, [load]);

  async function add() {
    setError(null);
    try {
      const input = parseContract(createInquiryContextNoteSchema, { kind, body, ...(kind === "follow_up" && followUpAt ? { followUpAt } : {}) }, "Pre-conforme note");
      await contextNotesRepository.add(inquiryId, input);
      setBody("");
      setFollowUpAt("");
      await load();
    } catch (caught) {
      setError(errorText(caught, "Could not save the note."));
    }
  }

  return (
    <div className="space-y-2 py-3 text-xs">
      <p className="font-semibold text-foreground">Pre-conforme notes</p>
      <ContextNoteList notes={notes} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1">
          <span>Type</span>
          <Select value={kind} onValueChange={(value) => { const next = INQUIRY_CONTEXT_NOTE_KINDS.find((candidate) => candidate === value); if (next) setKind(next); }}>
            <SelectTrigger aria-label="Note type" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INQUIRY_CONTEXT_NOTE_KINDS.map((value) => <SelectItem key={value} value={value}>{INQUIRY_CONTEXT_NOTE_LABELS[value]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {kind === "follow_up" ? <label><span>Follow up on<RequirementMark requirement="optional" /></span><DatePicker value={followUpAt} onValueChange={setFollowUpAt} className={field} /></label> : null}
        <label className="grow"><span>Note<RequirementMark requirement="required" /></span><input value={body} maxLength={2000} onChange={(event) => setBody(event.target.value)} className={field} /></label>
        <button type="button" disabled={!body.trim()} onClick={() => void add()} className="rounded-md border border-border px-3 py-1.5 font-semibold disabled:opacity-50">Add</button>
      </div>
      <InlineError message={error} />
    </div>
  );
}

export function PreConformeContextPanel({ eventId }: { eventId: string }) {
  const context = useResource(eventPreConformeContext, eventId);
  const notes = context.status === "ready" ? context.data : context.status === "error" ? [] : null;
  return (
    <section className="rounded-lg border border-border bg-card p-5 text-sm">
      <h2 className="text-lg font-semibold">Pre-conforme context</h2>
      <p className="mt-1 text-muted-foreground">Notes, scope flags and follow-ups PMCM logged on the inquiry before the conforme.</p>
      <div className="mt-3">{notes ? <ContextNoteList notes={notes} /> : <LoadingState label="Loading…" shape="list" rows={2} />}</div>
    </section>
  );
}
