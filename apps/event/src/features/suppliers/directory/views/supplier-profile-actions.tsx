"use client";

import { useEffect, useState } from "react";
import { createSupplierReliabilityNoteSchema, createSupplierReviewSchema, type PrismPmcmSupplierEngagement, type PrismPmcmSupplierProfile, type PrismSupplierCategory } from "@prism/types";
import { DatePicker } from "@prism/ui/components/date-picker";
import { Button } from "@prism/ui/components/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import type { SupplierActionDraft } from "../use-cases/submit-supplier-action";
import type { SupplierActionResult } from "../use-cases/save-supplier-action";
import { RequirementMark } from "@prism/ui/components/field";

type SubmitAction = (action: SupplierActionDraft) => Promise<SupplierActionResult>;
type SupplierEditForm = { name: string; categoryId: string; contactName: string; email: string; phone: string; serviceInclusions: string; performanceNotes: string; capacityRating: "" | "small" | "medium" | "large" };
type SupplierTierFormState = { tier: "tier_1" | "tier_2" | "pending_first_event"; reason: string; eventId: string; idempotencyKey: string };
type SupplierReviewFormState = { eventId: string; rating: string; notes: string; dimensionRatings: Record<string, string>; idempotencyKey: string };
type SupplierReliabilityNoteFormState = { eventId: string; note: string; idempotencyKey: string };
type SupplierCertificationFormState = { fileName: string; documentType: string; issuer: string; expiresAt: string; status: string; notes: string };

const NONE = "none";
const RATING_OPTIONS = ["5", "4", "3", "2", "1"];

function eligibleEvents(engagements: PrismPmcmSupplierEngagement[], predicate: (engagement: PrismPmcmSupplierEngagement) => boolean) {
  return engagements.filter(predicate);
}

function FormSelect({ label, value, options, onValueChange }: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onValueChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1 text-xs text-muted-foreground">
      <span>{label}</span>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger aria-label={label} className="h-9 w-full min-w-0 bg-background text-sm text-foreground">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function EventChoice({ label, value, events, onChange }: { label: string; value: string; events: PrismPmcmSupplierEngagement[]; onChange: (eventId: string) => void }) {
  const options = [
    { value: NONE, label: "Choose an eligible event" },
    ...events.map((event) => ({ value: event.eventId, label: `${event.event.name} · ${event.event.date}` })),
  ];
  return <FormSelect label={label} value={value || NONE} options={options} onValueChange={(next) => onChange(next === NONE ? "" : next)} />;
}

export function SupplierProfileActions({
  profile,
  categories,
  engagements,
  actionSaving,
  actionResult,
  onSubmit,
}: {
  profile: PrismPmcmSupplierProfile;
  categories: PrismSupplierCategory[];
  engagements: { items: PrismPmcmSupplierEngagement[] } | null;
  actionSaving: boolean;
  actionResult: SupplierActionResult | null;
  onSubmit: SubmitAction;
}) {
  const supplier = profile.supplier;
  const [editForm, setEditForm] = useState<SupplierEditForm>({ name: supplier.name, categoryId: supplier.categoryId, contactName: supplier.contactName, email: supplier.email, phone: supplier.phone, serviceInclusions: supplier.serviceInclusions, performanceNotes: supplier.performanceNotes, capacityRating: supplier.capacityRating ?? "" });
  const [tierForm, setTierForm] = useState(() => ({ tier: "tier_1" as "tier_1" | "tier_2" | "pending_first_event", reason: "", eventId: "", idempotencyKey: crypto.randomUUID() }));
  const [reviewForm, setReviewForm] = useState(() => ({ eventId: "", rating: "4", notes: "", dimensionRatings: {} as Record<string, string>, idempotencyKey: crypto.randomUUID() }));
  const [noteForm, setNoteForm] = useState(() => ({ eventId: "", note: "", idempotencyKey: crypto.randomUUID() }));
  const [certificationForm, setCertificationForm] = useState({ fileName: "", documentType: "", issuer: "", expiresAt: "", status: "submitted", notes: "" });
  const engagementItems = engagements?.items ?? [];
  const reviewEvents = eligibleEvents(engagementItems, (engagement) => engagement.canReview);
  const promotionEvents = eligibleEvents(engagementItems, (engagement) => engagement.canPromote);
  const activeDimensions = profile.reviewDimensions.filter((dimension) => dimension.active);

  useEffect(() => {
    setEditForm({ name: supplier.name, categoryId: supplier.categoryId, contactName: supplier.contactName, email: supplier.email, phone: supplier.phone, serviceInclusions: supplier.serviceInclusions, performanceNotes: supplier.performanceNotes, capacityRating: supplier.capacityRating ?? "" });
    setTierForm({ tier: supplier.tier === "tier_2" ? "tier_1" : "tier_2", reason: "", eventId: "", idempotencyKey: crypto.randomUUID() });
    setReviewForm({ eventId: "", rating: "4", notes: "", dimensionRatings: {}, idempotencyKey: crypto.randomUUID() });
    setNoteForm({ eventId: "", note: "", idempotencyKey: crypto.randomUUID() });
    setCertificationForm({ fileName: "", documentType: "", issuer: "", expiresAt: "", status: "submitted", notes: "" });
  }, [supplier.id]);

  useEffect(() => {
    const activeIds = new Set(profile.reviewDimensions.filter((dimension) => dimension.active).map((dimension) => dimension.id));
    setReviewForm((current) => {
      const dimensionRatings = Object.fromEntries(Object.entries(current.dimensionRatings).filter(([dimensionId]) => activeIds.has(dimensionId)));
      return Object.keys(dimensionRatings).length === Object.keys(current.dimensionRatings).length ? current : { ...current, dimensionRatings };
    });
  }, [profile.supplier.categoryId, profile.reviewDimensions]);

  async function saveProfile() {
    await onSubmit({ kind: "update", supplierId: supplier.id, input: { ...editForm, capacityRating: editForm.capacityRating || null } });
  }

  async function saveTier() {
    if (supplier.tier === "pending_first_event") {
      const result = await onSubmit({ kind: "promote", supplierId: supplier.id, input: { eventId: tierForm.eventId, tier: tierForm.tier, reason: tierForm.reason, idempotencyKey: tierForm.idempotencyKey } });
      if (result.saved) setTierForm((current) => ({ ...current, reason: "", eventId: "", idempotencyKey: crypto.randomUUID() }));
      return;
    }
    const result = await onSubmit({ kind: "tier", supplierId: supplier.id, input: { tier: tierForm.tier, reason: tierForm.reason } });
    if (result.saved) setTierForm((current) => ({ ...current, reason: "" }));
  }

  async function saveReview() {
    const dimensionRatings = Object.entries(reviewForm.dimensionRatings).filter(([, value]) => value).map(([dimensionId, rating]) => ({ dimensionId, rating: Number(rating) }));
    const input = { eventId: reviewForm.eventId, rating: Number(reviewForm.rating), notes: reviewForm.notes, dimensionRatings: dimensionRatings.length ? dimensionRatings : undefined, idempotencyKey: reviewForm.idempotencyKey };
    if (!createSupplierReviewSchema.safeParse(input).success) return;
    const result = await onSubmit({ kind: "review", supplierId: supplier.id, input });
    if (result.saved) setReviewForm({ eventId: "", rating: "4", notes: "", dimensionRatings: {}, idempotencyKey: crypto.randomUUID() });
  }

  async function saveReliabilityNote() {
    const input = { eventId: noteForm.eventId, note: noteForm.note, idempotencyKey: noteForm.idempotencyKey };
    if (!createSupplierReliabilityNoteSchema.safeParse(input).success) return;
    const result = await onSubmit({ kind: "reliability-note", supplierId: supplier.id, input });
    if (result.saved) setNoteForm({ eventId: "", note: "", idempotencyKey: crypto.randomUUID() });
  }

  async function saveCertification() {
    const result = await onSubmit({ kind: "certification", supplierId: supplier.id, input: certificationForm });
    if (result.saved) setCertificationForm({ fileName: "", documentType: "", issuer: "", expiresAt: "", status: "submitted", notes: "" });
  }

  const pendingPromotion = supplier.tier === "pending_first_event";

  return (
    <section aria-labelledby="supplier-actions-heading" className="space-y-3">
      <h3 id="supplier-actions-heading" className="text-sm font-semibold">Supplier actions</h3>
      <fieldset disabled={actionSaving || Boolean(actionResult?.saved && actionResult.refreshFailed)} className="min-w-0 space-y-2">
        <ProfileEditForm supplier={supplier} categories={categories} form={editForm} onChange={setEditForm} actionSaving={actionSaving} onSave={saveProfile} onSubmit={onSubmit} />
        <SupplierTierForm pendingPromotion={pendingPromotion} form={tierForm} events={promotionEvents} actionSaving={actionSaving} onChange={setTierForm} onSave={saveTier} />
        <SupplierReviewForm form={reviewForm} events={reviewEvents} dimensions={activeDimensions} actionSaving={actionSaving} onChange={setReviewForm} onSave={saveReview} />
        <ReliabilityNoteForm form={noteForm} events={reviewEvents} actionSaving={actionSaving} onChange={setNoteForm} onSave={saveReliabilityNote} />
        <CertificationForm form={certificationForm} actionSaving={actionSaving} onChange={setCertificationForm} onSave={saveCertification} />
      </fieldset>
    </section>
  );
}

function ProfileEditForm({ supplier, categories, form, onChange, actionSaving, onSave, onSubmit }: {
  supplier: PrismPmcmSupplierProfile["supplier"];
  categories: PrismSupplierCategory[];
  form: SupplierEditForm;
  onChange: (form: SupplierEditForm) => void;
  actionSaving: boolean;
  onSave: () => Promise<void>;
  onSubmit: SubmitAction;
}) {
  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">Edit supplier profile</summary>
      <div className="mt-3 grid gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Supplier name<RequirementMark requirement="required" /></span><input value={form.name} onChange={(event) => onChange({ ...form, name: event.target.value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        <FormSelect label="Category" value={form.categoryId} options={categories.map((category) => ({ value: category.id, label: category.name }))} onValueChange={(categoryId) => onChange({ ...form, categoryId })} />
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Contact name<RequirementMark requirement="optional" /></span><input value={form.contactName} onChange={(event) => onChange({ ...form, contactName: event.target.value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Email<RequirementMark requirement="optional" /></span><input type="email" value={form.email} onChange={(event) => onChange({ ...form, email: event.target.value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Phone<RequirementMark requirement="optional" /></span><input value={form.phone} onChange={(event) => onChange({ ...form, phone: event.target.value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        <FormSelect
          label="Capacity or scale rating"
          value={form.capacityRating || NONE}
          options={[{ value: NONE, label: "Not rated" }, { value: "small", label: "Small" }, { value: "medium", label: "Medium" }, { value: "large", label: "Large" }]}
          onValueChange={(next) => onChange({ ...form, capacityRating: (next === NONE ? "" : next) as SupplierEditForm["capacityRating"] })}
        />
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Service inclusions<RequirementMark requirement="optional" /></span><textarea value={form.serviceInclusions} onChange={(event) => onChange({ ...form, serviceInclusions: event.target.value })} className="min-h-16 rounded-md border border-input bg-background p-2 text-sm text-foreground" /></label>
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Private PMCM notes<RequirementMark requirement="optional" /></span><textarea value={form.performanceNotes} onChange={(event) => onChange({ ...form, performanceNotes: event.target.value })} className="min-h-16 rounded-md border border-input bg-background p-2 text-sm text-foreground" /></label>
        <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" disabled={actionSaving || !form.name.trim()} onClick={() => void onSave()}>Save profile</Button><Button type="button" variant="outline" size="sm" disabled={actionSaving} onClick={() => void onSubmit({ kind: "update", supplierId: supplier.id, input: { bniMember: !supplier.bniMember } })}>{supplier.bniMember ? "Remove BNI member" : "Mark BNI member"}</Button></div>
      </div>
    </details>
  );
}

function SupplierTierForm({ pendingPromotion, form, events, actionSaving, onChange, onSave }: {
  pendingPromotion: boolean;
  form: SupplierTierFormState;
  events: PrismPmcmSupplierEngagement[];
  actionSaving: boolean;
  onChange: (form: SupplierTierFormState) => void;
  onSave: () => Promise<void>;
}) {
  const tierOptions: Array<{ value: SupplierTierFormState["tier"]; label: string }> = [
    { value: "tier_1", label: "Tier 1" },
    { value: "tier_2", label: "Tier 2" },
    ...(!pendingPromotion ? [{ value: "pending_first_event" as const, label: "Pending first event" }] : []),
  ];
  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">{pendingPromotion ? "Promote pending supplier" : "Change supplier tier"}</summary>
      <div className="mt-3 grid gap-2">
        <FormSelect label="New tier" value={form.tier} options={tierOptions} onValueChange={(tier) => onChange({ ...form, tier: tier as SupplierTierFormState["tier"] })} />
        {pendingPromotion ? <EventChoice label="Assessed completed event" value={form.eventId} events={events} onChange={(eventId) => onChange({ ...form, eventId })} /> : null}
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Reason<RequirementMark requirement="required" /></span><textarea required value={form.reason} onChange={(event) => onChange({ ...form, reason: event.target.value })} className="min-h-16 rounded-md border border-input bg-background p-2 text-sm text-foreground" /></label>
        <Button type="button" size="sm" disabled={actionSaving || !form.reason.trim() || (pendingPromotion && !form.eventId)} onClick={() => void onSave()}>{pendingPromotion ? "Promote" : "Change tier"}</Button>
      </div>
    </details>
  );
}

function SupplierReviewForm({ form, events, dimensions, actionSaving, onChange, onSave }: {
  form: SupplierReviewFormState;
  events: PrismPmcmSupplierEngagement[];
  dimensions: PrismPmcmSupplierProfile["reviewDimensions"];
  actionSaving: boolean;
  onChange: (form: SupplierReviewFormState) => void;
  onSave: () => Promise<void>;
}) {
  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">Add private review</summary>
      <div className="mt-3 grid gap-2">
        <EventChoice label="Completed event" value={form.eventId} events={events} onChange={(eventId) => onChange({ ...form, eventId })} />
        <FormSelect label="Rating" value={form.rating} options={RATING_OPTIONS.map((rating) => ({ value: rating, label: `${rating} out of 5` }))} onValueChange={(rating) => onChange({ ...form, rating })} />
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Review notes<RequirementMark requirement="required" /></span><textarea required value={form.notes} onChange={(event) => onChange({ ...form, notes: event.target.value })} className="min-h-16 rounded-md border border-input bg-background p-2 text-sm text-foreground" /></label>
        {dimensions.map((dimension) => (
          <div key={dimension.id} className="grid grid-cols-[1fr_100px] items-center gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 truncate" title={dimension.name}>{dimension.name}</span>
            <Select value={form.dimensionRatings[dimension.id] || NONE} onValueChange={(rating) => onChange({ ...form, dimensionRatings: { ...form.dimensionRatings, [dimension.id]: rating === NONE ? "" : rating } })}>
              <SelectTrigger aria-label={dimension.name} className="h-8 w-full min-w-0 bg-background text-sm text-foreground">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Not rated</SelectItem>
                {RATING_OPTIONS.map((rating) => <SelectItem key={rating} value={rating}>{rating}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        ))}
        <Button type="button" size="sm" disabled={actionSaving || !form.eventId || !form.notes.trim()} onClick={() => void onSave()}>Save review</Button>
      </div>
    </details>
  );
}

function ReliabilityNoteForm({ form, events, actionSaving, onChange, onSave }: {
  form: SupplierReliabilityNoteFormState;
  events: PrismPmcmSupplierEngagement[];
  actionSaving: boolean;
  onChange: (form: SupplierReliabilityNoteFormState) => void;
  onSave: () => Promise<void>;
}) {
  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">Add reliability note</summary>
      <div className="mt-3 grid gap-2">
        <EventChoice label="Completed event" value={form.eventId} events={events} onChange={(eventId) => onChange({ ...form, eventId })} />
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Note<RequirementMark requirement="required" /></span><textarea required value={form.note} onChange={(event) => onChange({ ...form, note: event.target.value })} className="min-h-16 rounded-md border border-input bg-background p-2 text-sm text-foreground" /></label>
        <Button type="button" size="sm" disabled={actionSaving || !form.eventId || !form.note.trim()} onClick={() => void onSave()}>Save note</Button>
      </div>
    </details>
  );
}

function CertificationForm({ form, actionSaving, onChange, onSave }: {
  form: SupplierCertificationFormState;
  actionSaving: boolean;
  onChange: (form: SupplierCertificationFormState) => void;
  onSave: () => Promise<void>;
}) {
  return (
    <details className="rounded-lg border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">Add certification metadata</summary>
      <div className="mt-3 grid gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground"><span>File name<RequirementMark requirement="required" /></span><input value={form.fileName} onChange={(event) => onChange({ ...form, fileName: event.target.value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Document type<RequirementMark requirement="required" /></span><input value={form.documentType} onChange={(event) => onChange({ ...form, documentType: event.target.value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Issuer<RequirementMark requirement="optional" /></span><input value={form.issuer} onChange={(event) => onChange({ ...form, issuer: event.target.value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
        <div className="grid gap-1 text-xs text-muted-foreground"><span>Expiry date</span><DatePicker aria-label="Expiry date" value={form.expiresAt} onValueChange={(value) => onChange({ ...form, expiresAt: value })} className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></div>
        <FormSelect
          label="Status"
          value={form.status}
          options={[{ value: "submitted", label: "Submitted" }, { value: "verified", label: "Verified" }, { value: "expired", label: "Expired" }, { value: "rejected", label: "Rejected" }]}
          onValueChange={(status) => onChange({ ...form, status })}
        />
        <label className="grid gap-1 text-xs text-muted-foreground"><span>Notes<RequirementMark requirement="optional" /></span><textarea value={form.notes} onChange={(event) => onChange({ ...form, notes: event.target.value })} className="min-h-16 rounded-md border border-input bg-background p-2 text-sm text-foreground" /></label>
        <Button type="button" size="sm" disabled={actionSaving || !form.fileName.trim() || !form.documentType.trim()} onClick={() => void onSave()}>Save certification</Button>
      </div>
    </details>
  );
}
