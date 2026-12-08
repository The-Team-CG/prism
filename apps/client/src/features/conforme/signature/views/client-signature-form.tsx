"use client";

import { SignaturePad } from "@prism/ui/signature";
import type { ClientSignatureState } from "../view-models/use-client-signature";
import { RequirementMark } from "@prism/ui/components/field";

type Fields = Pick<ClientSignatureState, "representativeName" | "setRepresentativeName" | "designation" | "setDesignation" | "companyAddress" | "setCompanyAddress" | "mark" | "setMark">;

export function ClientSignatureForm({ state, heading, confirmation, signLabel, signing, canSign, onSign }: {
  state: Fields;
  heading: string;
  confirmation: string;
  signLabel: string;
  signing: boolean;
  canSign: boolean;
  onSign: () => void;
}) {
  return (
    <section aria-label={heading} className="space-y-4 border-t-2 border-foreground pt-6">
      <h2 className="text-lg font-semibold text-foreground">{heading}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm">
          <span className="font-semibold text-foreground">Representative<RequirementMark requirement="required" /></span>
          <input value={state.representativeName} maxLength={120} onChange={(event) => state.setRepresentativeName(event.target.value)} className="h-10 rounded-md border border-border bg-white px-3" />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-semibold text-foreground">Designation<RequirementMark requirement="required" /></span>
          <input value={state.designation} maxLength={80} onChange={(event) => state.setDesignation(event.target.value)} placeholder="President" className="h-10 rounded-md border border-border bg-white px-3" />
        </label>
      </div>
      <label className="grid gap-1.5 text-sm">
        <span className="font-semibold text-foreground">Company address<RequirementMark requirement="required" /></span>
        <textarea value={state.companyAddress} maxLength={300} rows={2} onChange={(event) => state.setCompanyAddress(event.target.value)} className="rounded-md border border-border bg-white px-3 py-2" />
      </label>
      <SignaturePad value={state.mark} onChange={state.setMark} className="max-w-md" />
      <p className="text-xs leading-5 text-muted-foreground">{confirmation}</p>
      <button type="button" disabled={!canSign || signing} onClick={onSign} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">
        {signing ? "Signing…" : signLabel}
      </button>
    </section>
  );
}
