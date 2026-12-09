"use client";

import { useEffect, useState } from "react";
import { PrismApiError } from "@prism/api-client";
import { answerInquiryQuestionsSchema, parseContract, type InquiryAskableField, type InquiryInfoRequestStatus, type PrismPublicInquiryQuestions } from "@prism/types";
import { inquiryQuestionsRepository } from "../data/inquiry-questions-repository";
import { errorText } from "@prism/ui/error-text";

export type InquiryQuestionsClosedReason = Exclude<InquiryInfoRequestStatus, "open"> | "invalid" | "unavailable";
type Answers = Partial<Record<InquiryAskableField, string>>;

function loadFailure(caught: unknown): InquiryQuestionsClosedReason {
  return caught instanceof PrismApiError && caught.status >= 500 ? "unavailable" : "invalid";
}

export function useInquiryQuestionsViewModel(token: string) {
  const [questions, setQuestions] = useState<PrismPublicInquiryQuestions | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "sending" | "sent" | "closed">(token ? "loading" : "closed");
  const [closedReason, setClosedReason] = useState<InquiryQuestionsClosedReason>("invalid");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    void inquiryQuestionsRepository.get(token).then((loaded) => {
      setQuestions(loaded);
      setAnswers(Object.fromEntries(loaded.fields.map((field) => [field, loaded.current[field] ?? ""])));
      if (loaded.status === "open") return setStatus("ready");
      setClosedReason(loaded.status);
      setStatus("closed");
    }).catch((caught: unknown) => {
      setClosedReason(loadFailure(caught));
      setStatus("closed");
    });
  }, [token]);

  async function send() {
    setStatus("sending");
    setError(null);
    try {
      setQuestions(await inquiryQuestionsRepository.answer(token, parseContract(answerInquiryQuestionsSchema, { answers, message }, "Your answers")));
      setStatus("sent");
    } catch (caught) {
      setError(errorText(caught, "Could not send your answers."));
      setStatus("ready");
    }
  }

  return {
    questions,
    answers,
    message,
    setAnswer: (field: InquiryAskableField, value: string) => setAnswers((current) => ({ ...current, [field]: value })),
    setMessage,
    status,
    closedReason,
    error,
    send,
  };
}
