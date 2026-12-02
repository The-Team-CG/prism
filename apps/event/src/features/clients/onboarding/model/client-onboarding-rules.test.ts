import { describe, expect, it } from "vitest";
import { canResendPortalInvitation } from "./client-onboarding-rules";

describe("portal invitation resend", () => {
  it.each([
    { status: "not_sent", viewer: "pmcm-admin" as const, expected: true },
    { status: "expired", viewer: "pmcm-admin" as const, expected: true },
    { status: "sent", viewer: "pmcm-admin" as const, expected: false },
    { status: "opened", viewer: "pmcm-admin" as const, expected: false },
    { status: "expired", viewer: "coordinator" as const, expected: false },
    { status: "not_sent", viewer: null, expected: false },
  ])("resend availability for status $status and viewer $viewer is $expected", ({ status, viewer, expected }) => {
    expect(canResendPortalInvitation({ portalInvitationStatus: status }, viewer)).toBe(expected);
  });
});
