"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ChevronDown, Plus, Users } from "lucide-react";
import { Alert, AlertDescription } from "@prism/ui/components/alert";
import { Button } from "@prism/ui/components/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import type { CreateSupplierInput, PrismSupplierCategory } from "@prism/types";
import type { EventSession } from "@/app/lib/session";
import { useResource } from "@prism/portal-query";
import { SupplierApplicationsInboxView, supplierApplicationsInbox } from "@/features/suppliers/applications";
import { pmcmSupplierNextBookings } from "@/features/pmcm-overview";
import { useSupplierDirectoryViewModel } from "../view-models/use-supplier-directory-view-model";
import type { SupplierActionResult } from "../use-cases/save-supplier-action";
import { SupplierProfilePage } from "./supplier-detail-drawer";
import { SupplierDirectoryCards } from "./supplier-directory-table";
import styles from "./supplier-workspace.module.css";

/** Each supplier's next confirmed booking, by supplier id; undefined until it loads. */
function useSupplierNextBookings() {
  const upcoming = useResource(pmcmSupplierNextBookings, "signed-in").data?.items;
  return useMemo(() => (upcoming ? new Map(upcoming.map((booking) => [booking.supplierId, booking] as const)) : undefined), [upcoming]);
}

export function SupplierDirectory({
  view,
  session,
  onOpenEvent,
}: {
  view: string;
  session: EventSession | null;
  onOpenEvent: (eventId: string) => void;
}) {
  const directory = useSupplierDirectoryViewModel({ view, session });
  const nextBookings = useSupplierNextBookings();
  const [applicationsOpen, setApplicationsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateSupplierInput>({ categoryId: "", name: "", tier: "pending_first_event" });
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  const previousSupplierId = useRef<string | null>(null);

  useEffect(() => {
    if (previousSupplierId.current && !directory.selectedSupplierId) {
      window.setTimeout(() => {
        const opener = returnFocusRef.current;
        if (opener?.isConnected) opener.focus();
        else document.getElementById("supplier-directory-heading")?.focus();
      }, 0);
    }
    previousSupplierId.current = directory.selectedSupplierId;
  }, [directory.selectedSupplierId]);

  useEffect(() => {
    if (!createForm.categoryId && directory.categories[0]?.id) setCreateForm((form) => ({ ...form, categoryId: directory.categories[0].id }));
  }, [createForm.categoryId, directory.categories]);

  async function createSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await directory.submitAction({ kind: "create", input: createForm });
    if (result.saved) {
      setCreateForm({ categoryId: directory.categories[0]?.id ?? "", name: "", tier: "pending_first_event" });
      setCreateOpen(false);
    }
  }

  if (!directory.canRead) {
    return <Alert variant="destructive"><AlertDescription>Supplier workspace access requires a signed-in PMCM account.</AlertDescription></Alert>;
  }

  // A supplier opens as its own page; All suppliers returns to the directory where it was.
  if (directory.selectedSupplierId) {
    return (
        <SupplierProfilePage
          key={`${session?.id ?? ""}:${directory.selectedSupplierId}`}
          supplierId={directory.selectedSupplierId}
          profile={directory.profile}
          profileLoading={directory.profileLoading}
          profileError={directory.profileError}
          categories={directory.categories}
          engagements={directory.engagements}
          engagementsLoading={directory.engagementsLoading}
          engagementsError={directory.engagementsError}
          reviews={directory.reviews}
          reviewsLoading={directory.reviewsLoading}
          certifications={directory.certifications}
          certificationsLoading={directory.certificationsLoading}
          records={directory.records}
          recordsLoading={directory.recordsLoading}
          recordsError={directory.recordsError}
          profilePeriod={directory.profilePeriod}
          recordsPeriod={directory.recordsPeriod}
          engagementPage={directory.engagementPage}
          actionSaving={directory.actionSaving}
          actionResult={directory.actionResult}
          onClose={directory.closeSupplier}
          onRetry={() => { void directory.refresh().catch(() => undefined); }}
          onOpenEvent={onOpenEvent}
          onProfilePeriodChange={directory.setProfilePeriod}
          onRecordsPeriodChange={directory.setRecordsPeriod}
          onEngagementPageChange={directory.setEngagementPage}
          onSubmitAction={directory.submitAction}
        />
    );
  }

  return (
    <div className={styles.workspace}>
      <SupplierDirectoryToolbar
        applicationsOpen={applicationsOpen}
        createOpen={createOpen}
        createDisabled={Boolean(directory.actionResult?.saved && directory.actionResult.refreshFailed)}
        onToggleApplications={() => setApplicationsOpen((open) => !open)}
        onToggleCreate={() => setCreateOpen((open) => !open)}
      />
      {directory.actionResult?.saved && directory.actionResult.refreshFailed && !directory.selectedSupplierId ? <SavedRefreshWarning onRetry={() => { void directory.refresh().catch(() => undefined); }} /> : null}
      {createOpen ? <SupplierCreateForm form={createForm} categories={directory.categories} actionSaving={directory.actionSaving} actionResult={directory.actionResult} onChange={(patch) => setCreateForm((current) => ({ ...current, ...patch }))} onSubmit={(event) => void createSupplier(event)} /> : null}
      {applicationsOpen ? <SupplierApplicationsPanel /> : null}
      {directory.categoriesError ? <SupplierCategoryNotice message={directory.categoriesError} loaded={directory.categoriesLoaded} /> : null}

      <SupplierDirectoryCards
        directory={directory.directory}
        categories={directory.categories}
        query={directory.query}
        searchDraft={directory.searchDraft}
        loading={directory.directoryLoading}
        error={directory.directoryError}
        view={directory.view}
        selectedSupplierId={directory.selectedSupplierId}
        nextBookings={nextBookings}
        onSearch={directory.setSearchDraft}
        onQueryChange={directory.updateQuery}
        onSelectSupplier={(supplierId, trigger) => {
          returnFocusRef.current = trigger;
          directory.openSupplier(supplierId);
        }}
        onRefresh={() => { void directory.refresh().catch(() => undefined); }}
        onRetry={() => { void directory.refresh().catch(() => undefined); }}
      />


    </div>
  );
}

/** The page's one filled button (New supplier), and a banner when supplier applications wait for review. */
function SupplierDirectoryToolbar({ applicationsOpen, createOpen, createDisabled, onToggleApplications, onToggleCreate }: {
  applicationsOpen: boolean;
  createOpen: boolean;
  createDisabled: boolean;
  onToggleApplications: () => void;
  onToggleCreate: () => void;
}) {
  const applications = useResource(supplierApplicationsInbox, "signed-in");
  const waiting = applications.data?.length ?? 0;
  return (
    <div className="grid gap-3">
      <div id="supplier-directory-heading" tabIndex={-1} className="flex flex-wrap items-center justify-between gap-3 focus:outline-none">
        <h2 className="sr-only">Supplier directory</h2>
        <span aria-hidden />
        <Button type="button" size="sm" variant={createOpen ? "outline" : "default"} disabled={createDisabled} onClick={onToggleCreate}>{createOpen ? "Cancel" : <><Plus className="size-3.5" />New supplier</>}</Button>
      </div>
      {waiting > 0 || applicationsOpen ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/5 px-4 py-3 text-sm">
          <span className="flex items-center gap-2 text-foreground">
            <Users aria-hidden className="size-4 text-primary" />
            {waiting > 0 ? <><span className="font-semibold">{waiting} supplier {waiting === 1 ? "application" : "applications"}</span> waiting for review</> : "Supplier applications"}
          </span>
          <Button type="button" variant="ghost" size="sm" aria-expanded={applicationsOpen} aria-controls="supplier-applications-panel" onClick={onToggleApplications}>
            {applicationsOpen ? "Hide" : "Review"}<ChevronDown className={`size-3.5 ${applicationsOpen ? "rotate-180" : ""}`} />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function SupplierCreateForm({ form, categories, actionSaving, actionResult, onChange, onSubmit }: {
  form: CreateSupplierInput;
  categories: PrismSupplierCategory[];
  actionSaving: boolean;
  actionResult: SupplierActionResult | null;
  onChange: (patch: Partial<CreateSupplierInput>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="grid gap-3 border-b border-border bg-card p-5 md:grid-cols-2">
      <label className="grid gap-1 text-xs text-muted-foreground">Supplier name<input required value={form.name} onChange={(event) => onChange({ name: event.target.value })} className="h-9 rounded-md border border-border bg-input-background px-2 text-sm text-foreground" /></label>
      <div className="grid gap-1 text-xs text-muted-foreground"><span id="create-supplier-category-label">Category</span><Select value={form.categoryId} onValueChange={(categoryId) => onChange({ categoryId })}><SelectTrigger aria-labelledby="create-supplier-category-label" className="h-9 min-w-0 bg-input-background text-sm text-foreground"><SelectValue placeholder="Choose category" /></SelectTrigger><SelectContent>{categories.map((category) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent></Select></div>
      <label className="grid gap-1 text-xs text-muted-foreground">Contact name<input value={form.contactName ?? ""} onChange={(event) => onChange({ contactName: event.target.value })} className="h-9 rounded-md border border-border bg-input-background px-2 text-sm text-foreground" /></label>
      <label className="grid gap-1 text-xs text-muted-foreground">Email<input type="email" value={form.email ?? ""} onChange={(event) => onChange({ email: event.target.value || undefined })} className="h-9 rounded-md border border-border bg-input-background px-2 text-sm text-foreground" /></label>
      <label className="grid gap-1 text-xs text-muted-foreground">Phone<input value={form.phone ?? ""} onChange={(event) => onChange({ phone: event.target.value || undefined })} className="h-9 rounded-md border border-border bg-input-background px-2 text-sm text-foreground" /></label>
      <div className="grid gap-1 text-xs text-muted-foreground"><span id="create-supplier-tier-label">Initial tier</span><Select value={form.tier ?? "pending_first_event"} onValueChange={(tier) => onChange({ tier: tier as CreateSupplierInput["tier"] })}><SelectTrigger aria-labelledby="create-supplier-tier-label" className="h-9 min-w-0 bg-input-background text-sm text-foreground"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pending_first_event">Pending first event</SelectItem><SelectItem value="tier_1">Tier 1</SelectItem><SelectItem value="tier_2">Tier 2</SelectItem></SelectContent></Select></div>
      <div className="flex flex-wrap items-center gap-3 md:col-span-2"><Button type="submit" disabled={actionSaving || Boolean(actionResult?.saved && actionResult.refreshFailed) || !form.name.trim() || !form.categoryId}>Create supplier</Button>{actionResult && !actionResult.saved ? <span role="alert" className="text-xs text-destructive">{actionResult.message}</span> : null}</div>
    </form>
  );
}

function SavedRefreshWarning({ onRetry }: { onRetry: () => void }) {
  return <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-attention/25 bg-attention/5 px-3 py-2 text-sm"><span>Saved. Refresh failed.</span><Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry refresh</Button></div>;
}

function SupplierApplicationsPanel() {
  return <div id="supplier-applications-panel" className="border-b border-border bg-card p-5"><SupplierApplicationsInboxView /></div>;
}

function SupplierCategoryNotice({ message, loaded }: { message: string; loaded: boolean }) {
  if (loaded) return <p className="text-xs text-muted-foreground">Category filters could not be loaded. Directory results are still available.</p>;
  return <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>;
}
