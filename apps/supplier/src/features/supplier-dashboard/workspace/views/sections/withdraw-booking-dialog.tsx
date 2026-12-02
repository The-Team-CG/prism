"use client";

import { useState, type FormEvent } from "react";
import { UserMinus } from "lucide-react";
import { Input } from "@prism/ui/components/input";
import { FormDialog } from "@prism/ui/overlay";
import { supplierWithdrawalInput, type SupplierWithdrawalForm } from "../../model/supplier-workspace-rules";
import type { PrismSupplierQuoteRequest } from "../../model/supplier-workspace-types";

const EMPTY: SupplierWithdrawalForm = { reason: "", referralName: "", referralContact: "", sameRate: true };
const FIELD = "rounded-md border border-border bg-card px-3 py-2 text-sm";

/**
 * UAT 8.9: the supplier withdraws from their own booking. A reason is required; PMCM is alerted at once, and the supplier
 * can refer an equivalent replacement at the same rate.
 */
export function WithdrawBookingDialog({ req, eventName, open, onOpenChange, busy, onWithdraw }: {
  req: PrismSupplierQuoteRequest;
  eventName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: string | null;
  onWithdraw: (req: PrismSupplierQuoteRequest, form: SupplierWithdrawalForm) => void;
}) {
  const [form, setForm] = useState<SupplierWithdrawalForm>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const close = (next: boolean) => {
    if (!next) { setForm(EMPTY); setError(null); }
    onOpenChange(next);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = supplierWithdrawalInput(form);
    if ("error" in result) {
      setError(result.error ?? null);
      return;
    }
    setError(null);
    onWithdraw(req, form);
  };
  return (
    <FormDialog
      icon={UserMinus}
      tone="danger"
      open={open}
      onOpenChange={close}
      title="Withdraw from this event"
      description={eventName}
      submitLabel="Withdraw and alert PMCM"
      busyLabel="Sending…"
      busy={busy === `${req.id}:withdraw`}
      canSubmit={Boolean(form.reason.trim())}
      dirty={Boolean(form.reason.trim() || form.referralName.trim())}
      error={error}
      onSubmit={submit}
    >
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">PMCM is alerted right away. If you can, refer a supplier who can serve the event at the same rate.</p>
        <label className="grid gap-1.5 text-sm font-medium text-foreground">
          Reason for withdrawing
          <textarea required value={form.reason} onChange={(e) => setForm((c) => ({ ...c, reason: e.target.value }))} rows={3} maxLength={500} className={FIELD} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Replacement supplier (optional)
            <Input value={form.referralName} onChange={(e) => setForm((c) => ({ ...c, referralName: e.target.value }))} maxLength={160} className="h-10 rounded-md" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-foreground">
            Their contact number or email
            <Input value={form.referralContact} onChange={(e) => setForm((c) => ({ ...c, referralContact: e.target.value }))} maxLength={200} className="h-10 rounded-md" />
          </label>
        </div>
        {form.referralName.trim() ? (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={form.sameRate} onChange={(e) => setForm((c) => ({ ...c, sameRate: e.target.checked }))} className="size-4" />
            They will serve at the rate I agreed with PMCM
          </label>
        ) : null}
      </div>
    </FormDialog>
  );
}
