"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { parseContract, updateInquiryCompanyNameSchema, type PrismCompanyNameChange } from "@prism/types";
import { companyNameRepository } from "../data/company-name-repository";
import { errorText } from "@prism/ui/error-text";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";

export function CompanyNameEditor({ inquiryId, companyName }: { inquiryId: string; companyName: string }) {
  const [name, setName] = useState(companyName);
  const [current, setCurrent] = useState(companyName);
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState<PrismCompanyNameChange[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const load = useCallback(async () => {
    let next: PrismCompanyNameChange[] = [];
    try { next = await companyNameRepository.history(inquiryId); } catch { }
    if (mounted.current) setHistory(next);
  }, [inquiryId]);
  useEffect(() => { setName(companyName); setCurrent(companyName); void load(); }, [companyName, load]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const change = await companyNameRepository.update(inquiryId, parseContract(updateInquiryCompanyNameSchema, { companyName: name, reason }, "Company name"));
      setCurrent(change.toName);
      setReason("");
      await load();
    } catch (caught) {
      setError(errorText(caught, "Could not change the company name."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 py-3 text-xs">
      <p className="font-semibold text-foreground">Company name</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grow"><span>Name<RequirementMark requirement="required" /></span><input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="grow"><span>Reason<RequirementMark requirement="required" /></span><input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Company rebranded" className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" /></label>
        <button type="button" onClick={() => void save()} disabled={busy || !name.trim() || !reason.trim() || name.trim() === current.trim()} className="rounded-md border border-border px-3 py-1.5 font-semibold disabled:opacity-50">{busy ? "Saving…" : "Change name"}</button>
      </div>
      <InlineError message={error} />
      {history.length ? (
        <ul className="space-y-1 text-muted-foreground">
          {history.map((item) => <li key={item.id}>{formatPortalDateTime(item.changedAt)} · {item.fromName || "(none)"} → {item.toName} · {item.reason} · {item.changedBy}</li>)}
        </ul>
      ) : null}
    </div>
  );
}
