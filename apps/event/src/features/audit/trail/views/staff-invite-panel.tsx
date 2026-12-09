"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@prism/ui/components/button";
import { cx } from "@/features/pmcm-kit";
import { Input } from "@prism/ui/components/input";
import { Field, FieldLabel, RequirementMark } from "@prism/ui/components/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import type { useAccountAdminViewModel } from "../view-models/use-account-admin-view-model";

type AccountAdminVm = ReturnType<typeof useAccountAdminViewModel>;

export function StaffInvitePanel({ vm }: { vm: AccountAdminVm }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <UserPlus className="size-4" /> Invite staff
      </Button>
      {open ? (
        <div className="w-full basis-full">
          <StaffInviteForm vm={vm} onCancel={() => setOpen(false)} />
        </div>
      ) : null}
    </>
  );
}

export function StaffInviteForm({ vm, onCancel }: { vm: AccountAdminVm; onCancel: () => void }) {
  return (
    <form onSubmit={vm.submitInvite} className="grid gap-3 rounded-lg border border-border bg-surface-raised p-4 sm:grid-cols-2 lg:grid-cols-4">
      <p className="text-sm font-semibold text-foreground sm:col-span-2 lg:col-span-4">Invite a PMCM staff member</p>
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        <span>Name<RequirementMark requirement="required" /></span>
        <Input required value={vm.draft.name} onChange={(event) => vm.updateDraft("name", event.target.value)} placeholder="Full name" className="h-10 bg-white" />
      </label>
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        <span>Email<RequirementMark requirement="required" /></span>
        <Input required type="email" value={vm.draft.email} onChange={(event) => vm.updateDraft("email", event.target.value)} placeholder="name@pmcm.ph" className="h-10 bg-white" />
      </label>
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        <span>Organization<RequirementMark requirement="required" /></span>
        <Input value={vm.draft.organization} onChange={(event) => vm.updateDraft("organization", event.target.value)} placeholder="PMCM" className="h-10 bg-white" />
      </label>
      <Field>
        <FieldLabel htmlFor="staff-invite-role" requirement="required">Role</FieldLabel>
        <Select value={vm.draft.role} onValueChange={(value) => vm.updateDraft("role", value)}>
          <SelectTrigger id="staff-invite-role" className="w-full min-w-0 bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="coordinator">Coordinator</SelectItem>
            <SelectItem value="pmcm-admin">PMCM administrator</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit" disabled={vm.inviteBusy}>
          {vm.inviteBusy ? "Sending…" : "Send invitation"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        {vm.inviteFeedback ? (
          <p role="status" className={cx("text-xs", vm.inviteFeedback.tone === "success" ? "text-success" : "text-danger")}>{vm.inviteFeedback.text}</p>
        ) : null}
      </div>
    </form>
  );
}
