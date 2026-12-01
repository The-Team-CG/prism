"use client";

import { Wallet } from "lucide-react";
import { formatPortalDate } from "@prism/ui/format-date";
import { AmountHero, FileDrop, FormDialog } from "@prism/ui/overlay";
import { formatPeso } from "@prism/ui/payment-track";
import type { PayoutReceiptViewModel } from "../../view-models/use-payout-receipt";

const RECEIPT_ACCEPT = "application/pdf,image/jpeg,image/png";

/** Confirm a transfer reached the supplier, and attach their official receipt now or later. */
export function PayoutReceiptDialog({ vm }: { vm: PayoutReceiptViewModel }) {
  const target = vm.target;
  const addingReceipt = Boolean(target?.alreadyConfirmed);
  return (
    <FormDialog icon={Wallet} iconTone="success"
      open={target !== null}
      onOpenChange={(open) => { if (!open) vm.close(); }}
      title={addingReceipt ? "Send your official receipt" : "I received this payment"}
      description={target?.label}
      hero={target ? <AmountHero amount={formatPeso(target.record.amount)} label={`sent ${formatPortalDate(target.record.paymentDate)}`} caption={target.record.referenceNumber ? `Ref ${target.record.referenceNumber}` : undefined} /> : undefined}
      success={addingReceipt ? { title: "Receipt sent", description: "PMCM files it with this payment." } : { title: "Payment confirmed", description: "PMCM sees it's in your account." }}
      submitLabel={addingReceipt ? "Send receipt" : "Confirm received"}
      busyLabel="Sending…"
      busy={vm.busy}
      error={vm.error}
      onSubmit={(event) => { event.preventDefault(); void vm.submit(); }}
    >
      <FileDrop
        id="payout-official-receipt"
        label={`Your official receipt${addingReceipt ? "" : " (optional)"}`}
        accept={RECEIPT_ACCEPT}
        file={vm.file}
        onFile={vm.setFile}
        hint={addingReceipt ? "PDF or photo of the receipt you issued PMCM." : "PDF or photo, now or later."}
      />
    </FormDialog>
  );
}
