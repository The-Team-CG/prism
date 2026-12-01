"use client";

import { useEffect, useState } from "react";
import { Check, Files, Search } from "lucide-react";
import { LoadingState } from "@prism/ui/components/loading-state";
import { formatPortalDate } from "@prism/ui/format-date";
import { FileKindIcon, fileExpiry, formatFileSize } from "@prism/ui/file-library";
import { FormDialog } from "@prism/ui/overlay";
import { cn } from "@/app/components/ui/utils";
import type { ClientLibraryFile } from "../model/client-file-library";
import type { ClientFileLibraryViewModel } from "../view-models/use-client-file-library-view-model";

const fileKey = (file: ClientLibraryFile) => `${file.eventId}:${file.id}`;

/** One file the client could send again; an expired document can't be, so it says so instead. */
function ReuseCandidate({ file, selected, disabled, onSelect }: { file: ClientLibraryFile; selected: boolean; disabled: boolean; onSelect: () => void }) {
  const expiry = fileExpiry(file.expiresAt);
  const details = [file.eventName, file.addedAt ? formatPortalDate(file.addedAt) : null, formatFileSize(file.size)].filter(Boolean).join(" · ");
  return (
    <li>
      <button
        type="button"
        role="radio"
        aria-checked={selected}
        onClick={onSelect}
        disabled={disabled || Boolean(expiry?.expired)}
        className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60", selected && "bg-primary-soft hover:bg-primary-soft")}
      >
        <FileKindIcon kind={file.kind} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{file.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{details}</span>
          {expiry && expiry.tone !== "neutral" ? (
            <span className={expiry.expired ? "block text-xs text-danger" : "block text-xs text-attention"}>
              {expiry.expired ? `${expiry.label}. Upload a current one instead.` : expiry.label}
            </span>
          ) : null}
        </span>
        {selected ? <Check className="size-4 shrink-0 text-primary" aria-hidden /> : null}
      </button>
    </li>
  );
}

/**
 * Picks a file the client already has on another event and sends a copy for one of this event's requirements,
 * so recurring documents (permits, company papers, brand kits) don't have to be found and uploaded again.
 */
export function ClientFileReuseDialog({ vm }: { vm: ClientFileLibraryViewModel }) {
  const target = vm.reuseTarget;
  const query = vm.reuseQuery;
  const candidates = vm.reuseCandidates;
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  useEffect(() => setSelectedKey(null), [target]);
  const selected = candidates.find((file) => fileKey(file) === selectedKey) ?? null;
  return (
    <FormDialog icon={Files}
      open={Boolean(target)}
      onOpenChange={(open) => { if (!open) vm.closeReuse(); }}
      title="Use a file from another event"
      description={`A copy goes to ${target?.label ?? "this request"}; the original stays put.`}
      submitLabel="Send a copy"
      success={{ title: "Copy sent", description: `It's now under ${target?.label ?? "this request"}.` }}
      busyLabel="Sending…"
      busy={vm.busy}
      canSubmit={Boolean(selected)}
      onSubmit={(event) => { event.preventDefault(); if (selected) void vm.reuseFile(selected); }}
    >
      <label className="relative block">
        <span className="sr-only">Search your files</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => vm.setReuseQuery(event.currentTarget.value)}
          placeholder="Search your files"
          className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
      </label>
      <div className="-mx-2 min-h-24">
        {vm.reuseLoading ? (
          <LoadingState label="Loading your files…" className="px-2 py-4" />
        ) : candidates.length === 0 ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">{query ? "No files match your search." : "Your other events don't have files yet."}</p>
        ) : (
          <ul role="radiogroup" aria-label="Your files" className="space-y-0.5">
            {candidates.map((file) => (
              <ReuseCandidate key={fileKey(file)} file={file} selected={fileKey(file) === selectedKey} disabled={vm.busy} onSelect={() => setSelectedKey(fileKey(file))} />
            ))}
          </ul>
        )}
      </div>
    </FormDialog>
  );
}
