"use client";

import { useEffect, useState } from "react";
import { editPublicInquirySchema, parseContract, type PrismPublicInquiryEdit } from "@prism/types";
import { PrismApiError } from "@prism/api-client";
import { inquiryRepository } from "../../submit/data/inquiry-repository";
import { errorText } from "@prism/ui/error-text";

type EditForm = { eventName: string; eventType: string; eventDate: string; message: string; setupNotes: string };

export type InquiryEditClosedReason = "invalid" | "unavailable";

export function inquiryEditLoadFailure(caught: unknown): InquiryEditClosedReason {
  return caught instanceof PrismApiError && caught.status >= 500 ? "unavailable" : "invalid";
}

export function useInquiryEditViewModel(token: string) {
  const [inquiry, setInquiry] = useState<PrismPublicInquiryEdit | null>(null);
  const [form, setForm] = useState<EditForm>({ eventName: "", eventType: "", eventDate: "", message: "", setupNotes: "" });
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "saved" | "closed">(token ? "loading" : "closed");
  const [closedReason, setClosedReason] = useState<InquiryEditClosedReason>("invalid");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    void inquiryRepository.getEdit(token).then((loaded) => {
      setInquiry(loaded);
      setForm({ eventName: loaded.eventName, eventType: loaded.eventType, eventDate: loaded.eventDate, message: loaded.message, setupNotes: loaded.setupNotes ?? "" });
      setStatus("ready");
    }).catch((caught: unknown) => {
      setClosedReason(inquiryEditLoadFailure(caught));
      setStatus("closed");
    });
  }, [token]);

  async function save() {
    setStatus("saving");
    setError(null);
    try {
      setInquiry(await inquiryRepository.saveEdit(token, parseContract(editPublicInquirySchema, form, "Inquiry changes")));
      setStatus("saved");
    } catch (caught) {
      setError(errorText(caught, "Could not save your changes."));
      setStatus("ready");
    }
  }

  return {
    inquiry,
    form,
    setField: (key: keyof EditForm, value: string) => setForm((current) => ({ ...current, [key]: value })),
    status,
    closedReason,
    error,
    save,
  };
}
