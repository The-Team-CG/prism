"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PrismIssuedProposalSummary, PrismPreviousCostEstimate, PrismProposalDraftSource } from "@prism/types";
import type { ProposalDocumentContent } from "@prism/ui/proposal-document";
import { composeProposalDraftSections } from "@prism/types";
import { proposalIssuerRepository } from "../data/proposal-issuer-repository";
import {
  buildCostEstimateInput,
  buildIssueProposalInput,
  buildProposalDraftRequest,
  appendEstimateLines,
  draftLinesFrom,
  draftPackage,
  emptyEstimateLine,
  estimateTotal,
  type EstimateLineDraft,
} from "../model/proposal-issuer-rules";

const newLine = () => emptyEstimateLine(crypto.randomUUID());

export function useProposalIssuerViewModel(eventId: string) {
  const [latest, setLatest] = useState<PrismIssuedProposalSummary | null>(null);
  const [budgetAmount, setBudgetAmount] = useState("");
  const [lines, setLines] = useState<EstimateLineDraft[]>(() => [newLine()]);
  const [notes, setNotes] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);
  // What the form held before the last AI draft, so one click restores typed text.
  const [beforeDraft, setBeforeDraft] = useState<{ title: string; summary: string; revisionNote: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Option B's saved estimate; its lines are kept only to preview it.
  const [optionB, setOptionB] = useState<{ id: string; total: number; lines: EstimateLineDraft[] } | null>(null);
  // UAT 4.6: the issued version this draft started from, so a revision edits it instead of rebuilding it.
  const [startedFrom, setStartedFrom] = useState<number | null>(null);
  const [packageOverrideReason, setPackageOverrideReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  // Kept between attempts so a failed issue retries against the estimate it already created.
  const createdEstimateId = useRef<string | null>(null);
  // One key per drafted proposal: a retry after a failed attempt replays the same issue request instead of creating another version.
  const issueKey = useRef<string | null>(null);
  const currentEventId = useRef(eventId);
  currentEventId.current = eventId;

  /** Fills the form with the latest issued version, ready to edit into the next one. */
  const startFrom = useCallback((source: PrismProposalDraftSource | null) => {
    setStartedFrom(source?.versionNumber ?? null);
    setBudgetAmount(source ? String(source.budgetAmount) : "");
    setNotes(source?.notes ?? "");
    setLines(source && source.lines.length ? draftLinesFrom(source.lines, () => newLine().key) : [newLine()]);
    setTitle(source?.title ?? "");
    setSummary(source?.summary ?? "");
    setRevisionNote("");
    setOptionB(source?.optionB ? { id: source.optionB.costEstimateId, total: source.optionB.totalAmount, lines: draftLinesFrom(source.optionB.lines, () => newLine().key) } : null);
    setPackageOverrideReason(source?.packageOverrideReason ?? "");
    setBeforeDraft(null);
  }, []);

  const load = useCallback(async () => {
    const requestedEventId = eventId;
    try {
      const [result, source] = await Promise.all([proposalIssuerRepository.latest(requestedEventId), proposalIssuerRepository.draftSource(requestedEventId)]);
      if (currentEventId.current !== requestedEventId) return;
      setLatest(result.proposal);
      startFrom(source.draft);
    } catch (cause) {
      if (currentEventId.current === requestedEventId) setError(cause instanceof Error ? cause.message : "Could not load the issued proposal.");
    }
  }, [eventId, startFrom]);

  useEffect(() => {
    setLatest(null);
    setError(null);
    setNotice(null);
    createdEstimateId.current = null;
    issueKey.current = null;
    void load();
  }, [load]);

  function editProposal<T>(setter: (value: T) => void) {
    return (value: T) => {
      issueKey.current = null;
      setter(value);
    };
  }

  function editEstimate<T>(setter: (value: T) => void) {
    return editProposal((value: T) => {
      createdEstimateId.current = null;
      setter(value);
    });
  }

  const updateLine = (key: string, patch: Partial<EstimateLineDraft>) =>
    editEstimate(setLines)(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const addLine = () => editEstimate(setLines)([...lines, newLine()]);
  const [previousEstimates, setPreviousEstimates] = useState<PrismPreviousCostEstimate[]>([]);
  useEffect(() => {
    let current = true;
    proposalIssuerRepository.previousEstimates(eventId).then((result) => { if (current) setPreviousEstimates(result); }, () => { if (current) setPreviousEstimates([]); });
    return () => { current = false; };
  }, [eventId]);
  /** FR-19: consolidate the selected supplier quotes into the estimate lines. */
  async function addSelectedQuotes() {
    setError(null);
    try {
      const quoteLines = await proposalIssuerRepository.selectedQuoteLines(eventId);
      if (quoteLines.length === 0) {
        setNotice("No supplier quote is selected for this event yet.");
        return;
      }
      editEstimate(setLines)(appendEstimateLines(lines, quoteLines, () => newLine().key));
      setNotice(`Added ${quoteLines.length} selected supplier quote${quoteLines.length === 1 ? "" : "s"}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the selected quotes.");
    }
  }
  const applyPreviousEstimate = (estimate: PrismPreviousCostEstimate) => editEstimate(setLines)(appendEstimateLines(lines, estimate.lines, () => newLine().key));
  const removeLine = (key: string) => editEstimate(setLines)(lines.length > 1 ? lines.filter((line) => line.key !== key) : lines);

  /** Fills the title, summary and change note from the estimate. Nothing is issued; PMCM edits first. */
  async function draftWording() {
    if (drafting || busy) return;
    const requestedEventId = eventId;
    setDrafting(true);
    setError(null);
    setNotice(null);
    try {
      const request = buildProposalDraftRequest(requestedEventId, { budgetAmount, notes, lines, title, summary, revisionNote });
      const { draft } = await proposalIssuerRepository.draftWording(request);
      if (currentEventId.current !== requestedEventId) return;
      setBeforeDraft({ title, summary, revisionNote });
      editProposal(setTitle)(draft.title);
      editProposal(setSummary)(composeProposalDraftSections(draft.sections));
      if (latest) editProposal(setRevisionNote)(draft.revisionNote);
      setNotice("Draft wording added. Review and edit it before you issue.");
    } catch (cause) {
      if (currentEventId.current === requestedEventId) setError(cause instanceof Error ? cause.message : "Could not draft the wording.");
    } finally {
      if (currentEventId.current === requestedEventId) setDrafting(false);
    }
  }

  function undoDraft() {
    if (!beforeDraft) return;
    editProposal(setTitle)(beforeDraft.title);
    editProposal(setSummary)(beforeDraft.summary);
    editProposal(setRevisionNote)(beforeDraft.revisionNote);
    setBeforeDraft(null);
    setNotice("Your earlier wording is back.");
  }

  /** FR-62: saves the lines on screen as Option B, then clears them so PMCM builds Option A. */
  async function saveAsOptionB() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const estimate = await proposalIssuerRepository.createEstimate(eventId, buildCostEstimateInput({ budgetAmount, notes, lines, title, summary, revisionNote }));
      setOptionB({ id: estimate.id, total: estimate.totalAmount, lines });
      setLines([newLine()]);
      setNotice("Option B is saved. Build Option A, then issue the proposal with both packages.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save Option B.");
    } finally {
      setBusy(false);
    }
  }

  async function issue() {
    if (busy) return;
    const requestedEventId = eventId;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const draft = { budgetAmount, notes, lines, title, summary, revisionNote };
      let estimateId = createdEstimateId.current;
      if (!estimateId) {
        const estimate = await proposalIssuerRepository.createEstimate(requestedEventId, buildCostEstimateInput(draft));
        estimateId = estimate.id;
        createdEstimateId.current = estimateId;
      }
      issueKey.current ??= crypto.randomUUID();
      const version = await proposalIssuerRepository.issue(requestedEventId, buildIssueProposalInput(draft, estimateId, issueKey.current, { alternativeCostEstimateId: optionB?.id, packageOverrideReason }));
      if (currentEventId.current !== requestedEventId) return;
      createdEstimateId.current = null;
      issueKey.current = null;
      setNotice(`Version ${version.versionNumber} is issued. The client can now review it.`);
      // The form now holds the version just issued, so the next revision starts from it.
      await load();
    } catch (cause) {
      if (currentEventId.current === requestedEventId) setError(cause instanceof Error ? cause.message : "Could not issue this proposal.");
    } finally {
      if (currentEventId.current === requestedEventId) setBusy(false);
    }
  }

  const preview: ProposalDocumentContent = {
    title: title.trim() || "Untitled proposal",
    versionNumber: null,
    revisionNote,
    summary,
    packages: [draftPackage(lines), ...(optionB ? [draftPackage(optionB.lines)] : [])],
  };

  return {
    startedFrom,
    preview,
    categorySubtotals: draftPackage(lines).categories,
    optionB,
    clearOptionB: () => setOptionB(null),
    saveAsOptionB,
    packageOverrideReason,
    setPackageOverrideReason,
    latest,
    lines,
    total: estimateTotal(lines),
    budgetAmount,
    setBudgetAmount: editEstimate(setBudgetAmount),
    notes,
    setNotes: editEstimate(setNotes),
    title,
    setTitle: editProposal(setTitle),
    summary,
    setSummary: editProposal(setSummary),
    revisionNote,
    setRevisionNote: editProposal(setRevisionNote),
    busy,
    drafting,
    draftWording,
    addSelectedQuotes,
    previousEstimates,
    applyPreviousEstimate,
    canUndoDraft: beforeDraft !== null,
    undoDraft,
    error,
    notice,
    updateLine,
    addLine,
    removeLine,
    issue,
  };
}
