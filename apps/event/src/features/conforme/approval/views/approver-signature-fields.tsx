"use client";

import { SignaturePad } from "@prism/ui/signature";
import { LoadingState } from "@prism/ui/components/loading-state";
import type { ApproverSignatureState } from "../view-models/use-approver-signature";
import { RequirementMark } from "@prism/ui/components/field";

export function ApproverSignatureFields({ state }: { state: Pick<ApproverSignatureState, "title" | "setTitle" | "phone" | "setPhone" | "mark" | "setMark" | "loading"> }) {
  if (state.loading) return <LoadingState label="Loading your signature…" shape="form" rows={2} />;
  return (
    <section className="space-y-3 text-sm">
      <p className="font-semibold text-foreground">Approved by</p>
      <label className="grid gap-1">
        <span className="text-muted-foreground">Your title<RequirementMark requirement="required" /></span>
        <input value={state.title} maxLength={80} onChange={(event) => state.setTitle(event.target.value)} placeholder="CEO & Founder" className="h-10 rounded-md border border-border bg-white px-3" />
      </label>
      <label className="grid gap-1">
        <span className="text-muted-foreground">Phone<RequirementMark requirement="optional" /></span>
        <input value={state.phone} maxLength={40} onChange={(event) => state.setPhone(event.target.value)} className="h-10 rounded-md border border-border bg-white px-3" />
      </label>
      <SignaturePad value={state.mark} onChange={state.setMark} label="Your signature" />
    </section>
  );
}
