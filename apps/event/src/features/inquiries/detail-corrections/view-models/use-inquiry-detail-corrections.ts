"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { correctInquiryDetailSchema, parseContract, type CorrectInquiryDetailInput, type PrismInquiryDetailChange } from "@prism/types";
import { inquiryDetailCorrectionsRepository } from "../data/inquiry-detail-corrections-repository";

export function useInquiryDetailCorrections(inquiryId: string, onCorrected?: () => void) {
  const [history, setHistory] = useState<PrismInquiryDetailChange[]>([]);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const load = useCallback(async () => {
    let next: PrismInquiryDetailChange[] = [];
    try { next = await inquiryDetailCorrectionsRepository.history(inquiryId); } catch { }
    if (mounted.current) setHistory(next);
  }, [inquiryId]);
  useEffect(() => { void load(); }, [load]);

  const correct = useCallback(async (input: CorrectInquiryDetailInput) => {
    await inquiryDetailCorrectionsRepository.correct(inquiryId, parseContract(correctInquiryDetailSchema, input, "Inquiry correction"));
    await load();
    onCorrected?.();
  }, [inquiryId, load, onCorrected]);

  return { history, correct };
}
