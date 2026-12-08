"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { askInquiryClientSchema, parseContract, type AskInquiryClientInput, type PrismInquiryInfoRequest } from "@prism/types";
import { inquiryInfoRequestsRepository } from "../data/inquiry-info-requests-repository";

export function useInquiryInfoRequests(inquiryId: string, onChanged?: () => void) {
  const [requests, setRequests] = useState<PrismInquiryInfoRequest[]>([]);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const load = useCallback(async () => {
    let next: PrismInquiryInfoRequest[] = [];
    try { next = await inquiryInfoRequestsRepository.list(inquiryId); } catch { }
    if (mounted.current) setRequests(next);
  }, [inquiryId]);
  useEffect(() => { void load(); }, [load]);

  const ask = useCallback(async (input: AskInquiryClientInput) => {
    await inquiryInfoRequestsRepository.ask(inquiryId, parseContract(askInquiryClientSchema, input, "Questions for the client"));
    await load();
    onChanged?.();
  }, [inquiryId, load, onChanged]);

  const cancel = useCallback(async (requestId: string) => {
    await inquiryInfoRequestsRepository.cancel(inquiryId, requestId);
    await load();
    onChanged?.();
  }, [inquiryId, load, onChanged]);

  return { requests, ask, cancel };
}
