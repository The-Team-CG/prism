/** @vitest-environment jsdom */
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrismApiError } from "@prism/api-client";
import { useInquiryQuestionsViewModel } from "./use-inquiry-questions-view-model";

const mocks = vi.hoisted(() => ({ get: vi.fn(), answer: vi.fn() }));
vi.mock("../data/inquiry-questions-repository", () => ({ inquiryQuestionsRepository: mocks }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const open = {
  eventName: "Leadership summit", clientName: "Ana Cruz", askedBy: "Mara PMCM", note: "Is 2051 right?",
  fields: ["eventDate", "budgetRange"], current: { eventDate: "2051-03-14", budgetRange: "" }, status: "open", expiresAt: "2026-12-20T00:00:00.000Z",
};

describe("answering PMCM's questions", () => {
  it("starts from what the client sent and sends only valid answers", async () => {
    mocks.get.mockResolvedValueOnce(open);
    mocks.answer.mockResolvedValueOnce({ ...open, status: "answered" });
    const { result } = renderHook(() => useInquiryQuestionsViewModel("token"));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.answers).toEqual({ eventDate: "2051-03-14", budgetRange: "" });

    act(() => result.current.setAnswer("budgetRange", "Not a range"));
    await act(() => result.current.send());
    expect(mocks.answer).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/not a valid budget/);

    act(() => {
      result.current.setAnswer("eventDate", "2027-03-14");
      result.current.setAnswer("budgetRange", "PHP 500k-1M");
      result.current.setMessage("Sorry, typo.");
    });
    await act(() => result.current.send());
    expect(mocks.answer).toHaveBeenCalledWith("token", { answers: { eventDate: "2027-03-14", budgetRange: "PHP 500k-1M" }, message: "Sorry, typo." });
    expect(result.current.status).toBe("sent");
  });

  it.each([
    { label: "an answered link", load: () => mocks.get.mockResolvedValueOnce({ ...open, status: "answered" }), reason: "answered" },
    { label: "an unknown link", load: () => mocks.get.mockRejectedValueOnce(new PrismApiError(404, {})), reason: "invalid" },
    { label: "a server outage", load: () => mocks.get.mockRejectedValueOnce(new PrismApiError(500, {})), reason: "unavailable" },
  ])("closes the page for $label", async ({ load, reason }) => {
    load();
    const { result } = renderHook(() => useInquiryQuestionsViewModel("token"));
    await waitFor(() => expect(result.current.status).toBe("closed"));
    expect(result.current.closedReason).toBe(reason);
  });
});
