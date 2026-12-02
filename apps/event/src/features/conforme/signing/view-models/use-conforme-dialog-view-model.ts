"use client";

import { useEffect, useMemo, useState } from "react";
import { buildConformeQuotation, type PrismConformeDraft, type PrismConformeExecution, type PrismSignatureMark } from "@prism/types";
import { downloadConformePdf, loadConformeDraft, loadLatestConforme, prepareConforme, uploadSignedConformeScan } from "../use-cases/conforme-signing";

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * PMCM's conforme dialog: the latest version and its signing status, and the next version built live from the approved
 * proposal as PMCM sets VAT and notes, then signs it as approver.
 */
export function useConformeDialogViewModel(inquiryId: string, onPrepared: () => Promise<void> | void) {
  const [latest, setLatest] = useState<PrismConformeExecution | null>(null);
  const [draft, setDraft] = useState<PrismConformeDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vatEnabled, setVatEnabled] = useState(true);
  const [notes, setNotes] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [mark, setMark] = useState<PrismSignatureMark | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.allSettled([loadLatestConforme(inquiryId), loadConformeDraft(inquiryId)]).then(([latestResult, draftResult]) => {
      if (!active) return;
      if (latestResult.status === "fulfilled") setLatest(latestResult.value);
      else setError(message(latestResult.reason, "Unable to load the conforme."));
      if (draftResult.status === "fulfilled") {
        const loaded = draftResult.value;
        setDraft(loaded);
        setNotes(loaded.defaultNotes);
        setTitle(loaded.approver?.title ?? "");
        setPhone(loaded.approver?.phone ?? "");
        setMark(loaded.approver?.mark ?? null);
      } else {
        setDraftError(message(draftResult.reason, "The conforme can't be prepared yet."));
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, [inquiryId]);

  const preview = useMemo(() => (draft ? buildConformeQuotation(draft.source, { vatEnabled, notes }) : null), [draft, vatEnabled, notes]);
  const signed = latest?.status === "completed";
  const waiting = latest?.status === "awaiting_client" ? latest : null;
  const canPrepare = Boolean(draft && !signed && mark && title.trim());

  async function prepare() {
    if (!draft || !mark) return;
    setBusy(true);
    setError(null);
    try {
      const prepared = await prepareConforme(inquiryId, {
        vatEnabled,
        notes: notes.map((note) => note.trim()).filter(Boolean),
        approver: { mark, title: title.trim(), phone: phone.trim() || undefined },
      });
      setLatest(prepared);
      // The next version would be one higher; the draft follows it.
      setDraft({ ...draft, source: { ...draft.source, version: prepared.templateVersion + 1 } });
      await onPrepared();
    } catch (caught) {
      setError(message(caught, "Unable to send the conforme."));
    } finally {
      setBusy(false);
    }
  }

  /** The client signed on paper: the stored scan completes the conforme. Errors go back to the upload control. */
  async function uploadScan(file: File) {
    await uploadSignedConformeScan(inquiryId, file);
    await onPrepared();
  }

  async function downloadPdf() {
    setError(null);
    try { await downloadConformePdf(inquiryId); }
    catch (caught) { setError(message(caught, "Unable to download the conforme PDF.")); }
  }

  return {
    loading, busy, error, draftError, latest, waiting, signed, preview,
    vatEnabled, setVatEnabled, notes, setNotes, title, setTitle, phone, setPhone, mark, setMark,
    nextVersion: draft?.source.version ?? 1,
    canPrepare, prepare, downloadPdf, uploadScan,
  };
}

export type ConformeDialogViewModel = ReturnType<typeof useConformeDialogViewModel>;
