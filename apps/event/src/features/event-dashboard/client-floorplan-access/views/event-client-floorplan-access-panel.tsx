"use client";

import { useState } from "react";
import { useClientFloorplanAccessViewModel } from "../view-models/use-client-floorplan-access-view-model";
import { LoadingState } from "@prism/ui/components/loading-state";
import { InlineError } from "@prism/ui/components/error-state";

export function EventClientFloorplanAccessPanel({
  eventId,
}: {
  eventId: string;
}) {
  const vm = useClientFloorplanAccessViewModel(eventId);
  const [query, setQuery] = useState("");

  return (
    <section aria-labelledby="client-floorplan-access-title" className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="client-floorplan-access-title" className="text-lg font-semibold text-foreground">
            Shared floorplan access
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage approved Client accounts that can view this event’s submitted and approved floorplan snapshots.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void vm.reload()}
          disabled={vm.loading}
          className="rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50"
        >
          {vm.loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <InlineError message={vm.error} className="mt-3" />

      <FloorplanAccessContents vm={vm} eventId={eventId} query={query} setQuery={setQuery} />
    </section>
  );
}

type AccessViewModel = ReturnType<typeof useClientFloorplanAccessViewModel>;
type AccessContact = NonNullable<AccessViewModel["access"]>["secondaryContacts"][number];
function FloorplanAccessContents({ vm, eventId, query, setQuery }: { vm: AccessViewModel; eventId: string; query: string; setQuery: (value: string) => void }) {
  if (vm.loading && !vm.access) return <LoadingState label="Loading floorplan access…" shape="list" rows={3} className="mt-4" />;
  if (!vm.access) return <p className="mt-4 text-sm text-muted-foreground">Floorplan access is unavailable.</p>;
  return <>
    <PrimaryContactCard name={vm.access.primaryContact.name} email={vm.access.primaryContact.email} />
    <SecondaryContacts contacts={vm.access.secondaryContacts} busyUserId={vm.busyUserId} onRevoke={vm.revoke} />
    <EligibleContacts eventId={eventId} query={query} setQuery={setQuery} vm={vm} />
  </>;
}

function PrimaryContactCard({ name, email }: { name: string; email: string }) {
  return <div className="mt-4 rounded-lg border border-border bg-background p-3"><p className="text-sm font-semibold text-foreground">{name || email}<span className="ml-2 font-normal text-muted-foreground">Primary inquiry contact · always has access</span></p><p className="mt-1 text-xs text-muted-foreground">{email}</p></div>;
}

function SecondaryContacts({ contacts, busyUserId, onRevoke }: { contacts: AccessContact[]; busyUserId: string | null; onRevoke: (userId: string) => Promise<void> }) {
  return <div className="mt-4"><h3 className="text-sm font-semibold text-foreground">Secondary contacts</h3>{contacts.length ? <ul className="mt-2 divide-y divide-border rounded-lg border border-border">{contacts.map((contact) => <li key={contact.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><div><p className="text-sm font-semibold text-foreground">{contact.name}</p><p className="text-xs text-muted-foreground">{contact.email}</p></div><button type="button" onClick={() => void onRevoke(contact.id)} disabled={Boolean(busyUserId)} className="rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">{busyUserId === contact.id ? "Removing…" : "Remove access"}</button></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No secondary contacts have access.</p>}</div>;
}

function EligibleContacts({ eventId, query, setQuery, vm }: { eventId: string; query: string; setQuery: (value: string) => void; vm: AccessViewModel }) {
  return <><form className="mt-5 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void vm.search(query); }}><label htmlFor={`client-floorplan-access-search-${eventId}`} className="sr-only">Search approved Client accounts</label><input id={`client-floorplan-access-search-${eventId}`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search approved Client accounts" className="h-10 min-w-0 flex-1 rounded-md border border-border bg-background px-3 text-sm text-foreground" /><button type="submit" disabled={vm.searching || !query.trim()} className="rounded-md bg-foreground px-4 py-2 text-sm font-semibold text-background disabled:opacity-50">{vm.searching ? "Searching…" : "Search"}</button></form>
    {vm.candidates.length ? <ul aria-label="Eligible Client accounts" className="mt-3 divide-y divide-border rounded-lg border border-border">{vm.candidates.map((candidate) => <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-3 p-3"><div><p className="text-sm font-semibold text-foreground">{candidate.name}</p><p className="text-xs text-muted-foreground">{candidate.email}</p></div><button type="button" onClick={() => void vm.grant(candidate.id)} disabled={Boolean(vm.busyUserId)} className="rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground disabled:opacity-50">{vm.busyUserId === candidate.id ? "Adding…" : "Grant access"}</button></li>)}</ul> : null}
  </>;
}
