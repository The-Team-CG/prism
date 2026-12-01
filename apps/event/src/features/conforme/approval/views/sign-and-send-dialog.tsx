"use client";

import { PenLine } from "lucide-react";
import type { ReactNode } from "react";
import type { ConformeApproverInput } from "@prism/types";
import { FormDialog } from "@prism/ui/overlay";
import { useApproverSignature } from "../view-models/use-approver-signature";
import { ApproverSignatureFields } from "./approver-signature-fields";

/** PMCM signs an addendum as approver and sends it to the client to sign. */
export function SignAndSendDialog({ title, description, children, busy, onSend, onClose }: {
  title: string;
  description: string;
  children?: ReactNode;
  busy: boolean;
  onSend: (approver: ConformeApproverInput) => Promise<boolean>;
  onClose: () => void;
}) {
  const signature = useApproverSignature();
  return (
    <FormDialog icon={PenLine}
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={title}
      description={description}
      submitLabel="Sign and send to the client"
      busyLabel="Sending…"
      busy={busy}
      canSubmit={Boolean(signature.approver)}
      onSubmit={(event) => {
        event.preventDefault();
        if (signature.approver) void onSend(signature.approver).then((sent) => { if (sent) onClose(); });
      }}
    >
      {children}
      <ApproverSignatureFields state={signature} />
    </FormDialog>
  );
}
