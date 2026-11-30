"use client";

import { useId, useState } from "react";

/**
 * UAT 10.3: an issue is resolved only with a note saying what was done. "Mark resolved" opens the note in place, and
 * the resolve button stays off until the note has text.
 */
export function ResolveIssueControl({
  busy,
  onResolve,
  className,
}: {
  busy: boolean;
  onResolve: (resolution: string) => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const noteId = useId();
  if (!open) {
    return (
      <button type="button" disabled={busy} onClick={() => setOpen(true)} className={className ?? "h-10 rounded-md bg-success-soft px-3 text-xs font-semibold text-success disabled:opacity-60"}>
        Mark resolved
      </button>
    );
  }
  const resolution = note.trim();
  return (
    <form
      className="grid w-full gap-2 rounded-md border border-border bg-card p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!resolution) return;
        void onResolve(resolution).then(() => { setOpen(false); setNote(""); });
      }}
    >
      <label htmlFor={noteId} className="text-xs font-semibold text-foreground">Resolution note</label>
      <textarea
        id={noteId}
        required
        autoFocus
        rows={2}
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="What was done, and by whom"
        className="rounded-md border border-border bg-white px-3 py-2 text-sm"
      />
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => { setOpen(false); setNote(""); }} className="h-9 rounded-md border border-border px-3 text-xs font-semibold">
          Cancel
        </button>
        <button type="submit" disabled={busy || !resolution} className="h-9 rounded-md bg-success px-3 text-xs font-semibold text-white disabled:opacity-60">
          Resolve issue
        </button>
      </div>
    </form>
  );
}
