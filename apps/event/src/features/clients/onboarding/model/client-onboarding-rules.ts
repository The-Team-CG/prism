import type { PrismInquiry, PrismUserRole } from "@prism/types";

export function canResendPortalInvitation(
  inquiry: Pick<PrismInquiry, "portalInvitationStatus">,
  viewerRole: PrismUserRole | null,
) {
  const status = inquiry.portalInvitationStatus;
  return viewerRole === "pmcm-admin" && (status === "not_sent" || status === "expired");
}
