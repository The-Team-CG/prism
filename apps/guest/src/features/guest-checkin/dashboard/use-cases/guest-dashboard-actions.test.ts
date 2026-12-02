import { beforeEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  fetchWatermark: vi.fn(),
  fetchEvent: vi.fn(),
  saveSession: vi.fn(),
  withdrawFeedbackConsent: vi.fn(),
  checkIn: vi.fn(),
}));

vi.mock("../data/guest-dashboard-repository", () => ({
  guestDashboardRepository: repository,
}));

import { refreshGuestEventIfChanged, submitGuestCheckIn, withdrawGuestFeedbackConsent } from "./guest-dashboard-actions";
import type { PrismGuestSession } from "@prism/types";

const session = {
  id: "evt_sample",
  eventName: "Ayala Tech Summit",
  eventDate: "2026-06-18",
  clientName: "Ana Reyes",
  readiness: "Registration open",
  floorPlanStatus: "approved",
  guestAccessCode: "AYALA-TECH-MPLE",
  watermark: "2026-06-01T00:00:00.000Z",
  feedbackAvailability: "not_open",
  openedAt: "2026-06-01T00:00:00.000Z",
} as PrismGuestSession;

describe("refreshGuestEventIfChanged", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not fetch the full event when the watermark is unchanged", async () => {
    repository.fetchWatermark.mockResolvedValue({ watermark: session.watermark, feedbackAvailability: "not_open" });

    await expect(refreshGuestEventIfChanged(session)).resolves.toBe(session);
    expect(repository.fetchEvent).not.toHaveBeenCalled();
    expect(repository.saveSession).not.toHaveBeenCalled();
  });

  it("updates feedback availability when its window changes without an event edit", async () => {
    repository.fetchWatermark.mockResolvedValue({ watermark: session.watermark, feedbackAvailability: "open" });

    await expect(refreshGuestEventIfChanged(session)).resolves.toMatchObject({ feedbackAvailability: "open" });
    expect(repository.fetchEvent).not.toHaveBeenCalled();
    expect(repository.saveSession).toHaveBeenCalledWith(expect.objectContaining({ feedbackAvailability: "open" }));
  });

  it("fetches and persists the full event when the watermark changes", async () => {
    repository.fetchWatermark.mockResolvedValue({ watermark: "2026-06-02T00:00:00.000Z" });
    repository.fetchEvent.mockResolvedValue({ ...session, watermark: "2026-06-02T00:00:00.000Z" });

    await expect(refreshGuestEventIfChanged(session)).resolves.toMatchObject({ watermark: "2026-06-02T00:00:00.000Z" });
    expect(repository.fetchEvent).toHaveBeenCalledWith(session);
    expect(repository.saveSession).toHaveBeenCalledWith(expect.objectContaining({ watermark: "2026-06-02T00:00:00.000Z" }));
  });
});

describe("withdrawGuestFeedbackConsent", () => {
  it("withdraws only the saved receipt and removes it after the server confirms", async () => {
    repository.withdrawFeedbackConsent.mockResolvedValue({});
    const saved = { ...session, feedbackReceiptId: "feedback_own" };
    await expect(withdrawGuestFeedbackConsent(saved)).resolves.toMatchObject({ feedbackReceiptId: undefined });
    expect(repository.withdrawFeedbackConsent).toHaveBeenCalledWith(saved, "feedback_own", { withdrawPrivacyConsent: true, withdrawMarketingConsent: true });
    repository.withdrawFeedbackConsent.mockRejectedValueOnce(new Error("Offline"));
    repository.saveSession.mockClear();
    await expect(withdrawGuestFeedbackConsent(saved)).rejects.toThrow("Offline");
    expect(repository.saveSession).not.toHaveBeenCalled();
  });
});

describe("submitGuestCheckIn", () => {
  beforeEach(() => vi.clearAllMocks());

  it("remembers on this device when the guest checked in and the name they used, so feedback starts with it", async () => {
    repository.checkIn.mockResolvedValue({ accepted: true });
    repository.fetchEvent.mockResolvedValue(session);
    const now = new Date("2026-06-18T02:00:00.000Z");

    const named = await submitGuestCheckIn({ session, checkInMode: "name_search", guestName: " Isabel Fernandez ", consentAccepted: true }, now);
    expect(named).toMatchObject({ checkInSentAt: now.toISOString(), checkInName: "Isabel Fernandez" });

    const counted = await submitGuestCheckIn({ session, checkInMode: "headcount", consentAccepted: true }, now);
    expect(counted).not.toHaveProperty("checkInName");
  });
});
