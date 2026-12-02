"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertCircle, Download, FileSignature, FileUp, Plus, X } from "lucide-react";
import type { PrismInquiry } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { FocusPage } from "@prism/ui/overlay";
import { Switch } from "@prism/ui/components/switch";
import { ConformeDocument } from "@prism/ui/conforme-document";
import { formatPortalDate } from "@prism/ui/format-date";
import { ApproverSignatureFields } from "../../approval/views/approver-signature-fields";
import { useConformeDialogViewModel, type ConformeDialogViewModel } from "../view-models/use-conforme-dialog-view-model";

const MAX_SCAN_BYTES = 10 * 1024 * 1024;

type Latest = NonNullable<ConformeDialogViewModel["latest"]>;
type Frame = { context: string; onClose: () => void };

function ConformePdfButton({ vm, latest }: { vm: ConformeDialogViewModel; latest: Latest }) {
  return <Button type="button" variant="outline" onClick={() => void vm.downloadPdf()} className="gap-2"><Download className="size-4" /> {vm.signed ? "Download PDF" : `PDF of version ${latest.templateVersion}`}</Button>;
}

/** The signed conforme as the client signed it, with who signed and when. */
function SignedConforme({ latest }: { latest: Latest }) {
  const client = latest.signatures.find((signature) => signature.actorRole === "client");
  return (
    <>
      <p className="text-sm text-foreground">
        Signed by {client?.actorName ?? "the client"}{client ? ` on ${formatPortalDate(client.signedAt)}` : ""}. The event workspace is open.
      </p>
      <ConformeDocument document={latest.document} approver={latest.signatures.find((signature) => signature.actorRole === "pmcm")} client={client} />
    </>
  );
}

/** Loading, signed, or not ready to prepare: the conforme as it stands, with no form. */
function ConformeStatusPage({ vm, frame, pdf }: { vm: ConformeDialogViewModel; frame: Frame; pdf: ReactNode }) {
  return (
    <FocusPage icon={FileSignature} open onClose={frame.onClose} title="Conforme" context={frame.context} primaryAction={vm.signed ? pdf : undefined}>
      {vm.error ? <ErrorLine message={vm.error} /> : null}
      {vm.loading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading the conforme…</p> : null}
      {!vm.loading && vm.signed && vm.latest ? <SignedConforme latest={vm.latest} /> : null}
      {!vm.loading && !vm.signed ? <p className="text-sm text-foreground">{vm.draftError ?? "The conforme can't be prepared yet."}</p> : null}
    </FocusPage>
  );
}

function prepareLabel(vm: ConformeDialogViewModel): string {
  if (vm.busy) return "Sending…";
  return vm.waiting ? `Sign and send version ${vm.nextVersion}` : "Sign and send to the client";
}

/** The next version: VAT and notes beside what the client will sign, PMCM's signature, and a paper scan upload. */
function ConformeDraftPage({ vm, preview, frame, pdf }: { vm: ConformeDialogViewModel; preview: NonNullable<ConformeDialogViewModel["preview"]>; frame: Frame; pdf: ReactNode }) {
  return (
    <FocusPage icon={FileSignature}
      open
      onClose={frame.onClose}
      title="Conforme"
      context={frame.context}
      secondaryActions={pdf}
      primaryAction={<Button type="button" disabled={!vm.canPrepare || vm.busy} onClick={() => void vm.prepare()}>{prepareLabel(vm)}</Button>}
      preview={<ConformeDocument document={preview} />}
      previewLabel="What the client signs"
    >
      {vm.error ? <ErrorLine message={vm.error} /> : null}
      {vm.waiting ? (
        <p className="text-sm text-foreground">
          Version {vm.waiting.templateVersion} went to the client on {formatPortalDate(vm.waiting.createdAt)} and waits for their signature. Sending version {vm.nextVersion} replaces it.
        </p>
      ) : null}
      <ConformeChoices vm={vm} />
      <ApproverSignature vm={vm} />
      {vm.waiting ? <SignedScanUpload onUpload={vm.uploadScan} /> : null}
    </FocusPage>
  );
}

/**
 * UAT 5.1–5.2: PMCM's conforme. The next version is built from the approved proposal as PMCM sets VAT and notes; PMCM
 * signs it as approver and it goes to the client to sign. A client who signs on paper is recorded by uploading the scan.
 */
export function ConformeDialog({ inquiry, onChanged, onClose }: {
  inquiry: PrismInquiry;
  /** Refreshes the inquiry list after a version is sent or a signed scan completes the conforme. */
  onChanged: () => Promise<void> | void;
  onClose: () => void;
}) {
  const vm = useConformeDialogViewModel(inquiry.id, onChanged);
  const frame = { context: `${inquiry.companyName || inquiry.clientName} · ${inquiry.eventName}`, onClose: () => { if (!vm.busy) onClose(); } };
  const pdf = vm.latest ? <ConformePdfButton vm={vm} latest={vm.latest} /> : null;
  if (vm.loading || vm.signed || vm.draftError || !vm.preview) return <ConformeStatusPage vm={vm} frame={frame} pdf={pdf} />;
  return <ConformeDraftPage vm={vm} preview={vm.preview} frame={frame} pdf={pdf} />;
}

function ConformeChoices({ vm }: { vm: ConformeDialogViewModel }) {
  return (
    <section className="space-y-4">
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          <span className="block font-semibold text-foreground">12% VAT</span>
          <span className="text-muted-foreground">Added to the total</span>
        </span>
        <Switch checked={vm.vatEnabled} onCheckedChange={vm.setVatEnabled} aria-label="12% VAT" />
      </label>
      <div className="space-y-2 text-sm">
        <p className="font-semibold text-foreground">Notes</p>
        {vm.notes.map((note, index) => (
          <div key={index} className="flex items-start gap-2">
            <textarea
              aria-label={`Note ${index + 1}`}
              value={note}
              maxLength={500}
              rows={3}
              onChange={(event) => vm.setNotes(vm.notes.map((item, at) => (at === index ? event.target.value : item)))}
              className="w-full rounded-md border border-border bg-white px-3 py-2"
            />
            <button type="button" aria-label={`Remove note ${index + 1}`} onClick={() => vm.setNotes(vm.notes.filter((_, at) => at !== index))} className="mt-2 text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
        ))}
        {vm.notes.length < 12 ? (
          <button type="button" onClick={() => vm.setNotes([...vm.notes, ""])} className="flex items-center gap-1 text-sm font-semibold text-primary">
            <Plus className="size-4" /> Add a note
          </button>
        ) : null}
      </div>
    </section>
  );
}

function ApproverSignature({ vm }: { vm: ConformeDialogViewModel }) {
  return (
    <div className="border-t border-border pt-5">
      <ApproverSignatureFields state={{ ...vm, loading: false }} />
    </div>
  );
}

/** A client who signed the printed PDF: PMCM uploads the scan, which completes the conforme. */
function SignedScanUpload({ onUpload }: { onUpload: (file: File) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function choose(selected: File | undefined) {
    setError(null);
    if (!selected) return;
    if (!(selected.type === "application/pdf" || selected.name.toLowerCase().endsWith(".pdf"))) { setError("Only PDF files are accepted."); return; }
    if (selected.size > MAX_SCAN_BYTES) { setError("The file must be smaller than 10 MB."); return; }
    setFile(selected);
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try { await onUpload(file); setDone(true); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Upload failed"); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-2 border-t border-border pt-5 text-sm">
      <p className="font-semibold text-foreground">Signed on paper?</p>
      <p className="text-muted-foreground">Upload the client&apos;s signed copy of the PDF.</p>
      {done ? <p className="text-foreground">Signed conforme uploaded.</p> : (
        <>
          <input ref={input} type="file" accept=".pdf,application/pdf" className="hidden" aria-label="Signed conforme PDF" onChange={(event) => choose(event.target.files?.[0])} />
          <button type="button" onClick={() => input.current?.click()} className="flex w-full items-center gap-2 rounded-md border border-dashed border-border px-3 py-3 text-left hover:bg-secondary/50">
            <FileUp className="size-4 text-muted-foreground" />
            <span className="truncate">{file ? file.name : "Choose the signed PDF"}</span>
          </button>
          {error ? <ErrorLine message={error} /> : null}
          <Button type="button" variant="outline" disabled={!file || busy} onClick={() => void upload()} className="w-full">{busy ? "Uploading…" : "Upload signed conforme"}</Button>
        </>
      )}
    </section>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" /> {message}
    </p>
  );
}
