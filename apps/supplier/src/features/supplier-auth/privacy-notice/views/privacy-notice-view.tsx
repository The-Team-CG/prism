"use client";

import { PRISM_PRIVACY_NOTICE } from "@prism/types";
import { PrismAuthShell } from "@prism/ui/auth-shell";
import { PrismPrivacyNoticeScreen } from "@prism/ui/privacy-notice";
import { SUPPLIER_PORTAL_STATEMENT } from "../../sign-in/model/supplier-portal-copy";
import { usePrivacyNoticeViewModel } from "../view-models/use-privacy-notice-view-model";

/** The privacy notice: its key points to agree to on first sign-in, or the full notice to read any time. */
export function PrivacyNoticeView() {
  const vm = usePrivacyNoticeViewModel();
  const acknowledging = vm.mode.kind === "acknowledge";

  return (
    <PrismAuthShell
      portal="supplier"
      portalName="Supplier portal"
      statement={SUPPLIER_PORTAL_STATEMENT}
      homeHref="/"
      wide
      title={acknowledging ? "Before you continue" : PRISM_PRIVACY_NOTICE.title}
      description={acknowledging ? "Here is how PMCM handles your information, in short. Agree to continue to your portal." : undefined}
    >
      <PrismPrivacyNoticeScreen
        notice={PRISM_PRIVACY_NOTICE}
        acknowledging={acknowledging}
        busy={vm.busy}
        error={vm.error}
        onAcknowledge={() => void vm.acknowledge()}
      />
    </PrismAuthShell>
  );
}
