"use client";

import { useEffect, useState } from "react";
import { conformeApproverSchema, type PrismSavedApproval, type PrismSignatureMark } from "@prism/types";
import { approvalRepository } from "../data/approval-repository";

/**
 * PMCM's "Approved by": title, phone and signature, started from the approval they last signed with. `initial` skips the
 * load when the caller already has it; `approver` is the valid input to send, or null while something is missing.
 */
export function useApproverSignature(initial?: PrismSavedApproval | null) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [mark, setMark] = useState<PrismSignatureMark | null>(initial?.mark ?? null);
  const [loading, setLoading] = useState(initial === undefined);

  useEffect(() => {
    if (initial !== undefined) return;
    let active = true;
    approvalRepository.mine()
      .then((saved) => {
        if (!active || !saved) return;
        setTitle(saved.title);
        setPhone(saved.phone ?? "");
        setMark(saved.mark);
      })
      .catch(() => undefined)
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initial]);

  const parsed = conformeApproverSchema.safeParse({ mark, title, phone: phone.trim() || undefined });
  return { loading, title, setTitle, phone, setPhone, mark, setMark, approver: parsed.success ? parsed.data : null };
}

export type ApproverSignatureState = ReturnType<typeof useApproverSignature>;
