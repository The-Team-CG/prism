"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import type { PrismCommunicationParticipantChoice } from "@prism/types";
import { roleName, type ChatThread } from "@prism/ui/chat";
import { Button } from "@prism/ui/components/button";
import { Avatar, DetailsPanel, OverlaySection } from "@prism/ui/overlay";
import { addableChoices, removalBlocker } from "../model/conversation-members";
import type { EventMessageManage } from "../view-models/use-event-messages-view-model";

function errorText(reason: unknown) {
  return reason instanceof Error ? reason.message : "Something went wrong. Try again.";
}

/** Runs one change, showing its refusal in place rather than failing silently. */
function useChange() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(change: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await change();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run };
}

/** PMCM's People sheet for an open conversation: who is in it, removing and adding people, and closing it. */
export function ConversationPeopleSheet({ thread, manage }: { thread: ChatThread; manage: EventMessageManage }) {
  const [open, setOpen] = useState(false);
  const [eligible, setEligible] = useState<PrismCommunicationParticipantChoice[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const change = useChange();
  const members = thread.participants;
  const choices = addableChoices(eligible, members);
  const closed = thread.status === "closed";

  // The eligible list is fetched when the sheet opens, so it reflects who can join now.
  useEffect(() => {
    if (!open || !thread.eventId) return;
    let cancelled = false;
    void manage.eligible(thread.eventId).then((next) => {
      if (!cancelled) setEligible(next);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, thread.eventId, manage]);

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="shadow-none" onClick={() => setOpen(true)}>
        <Users />
        People
      </Button>
      <DetailsPanel icon={Users}
        open={open}
        onOpenChange={setOpen}
        title={`People in ${thread.subject}`}
        description="Members see each other's names; emails stay private."
        footer={closed ? (
          <Button type="button" variant="outline" className="shadow-none" disabled={change.busy} onClick={() => void change.run(() => manage.setStatus(thread, "open"))}>
            Reopen conversation
          </Button>
        ) : (
          <Button type="button" variant="outline" className="shadow-none" disabled={change.busy} onClick={() => void change.run(() => manage.setStatus(thread, "closed"))}>
            Close conversation
          </Button>
        )}
      >
        <OverlaySection title="Members">
          <ul className="space-y-1">
            {members.map((member) => {
              const blocker = removalBlocker(members, member.actorId);
              const name = member.name?.trim() || roleName(member.actorRole);
              return (
                <li key={member.actorId} className="flex min-h-12 items-center gap-3 text-sm">
                  <Avatar name={name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-foreground">{name}</span>
                    <span className="block text-xs text-muted-foreground">{roleName(member.actorRole)}</span>
                  </span>
                  <Button type="button" variant="ghost" size="sm" className="shadow-none" disabled={change.busy || Boolean(blocker)} title={blocker} onClick={() => void change.run(() => manage.removePerson(thread, member.actorId))}>
                    Remove
                  </Button>
                </li>
              );
            })}
          </ul>
        </OverlaySection>

        <OverlaySection title="Add people" description="They'll see earlier messages in this conversation.">
          {choices.length ? (
            <ul className="space-y-1">
              {choices.map((person) => (
                <li key={person.id}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                    <input
                      type="checkbox"
                      checked={selected.includes(person.id)}
                      onChange={() => setSelected((current) => (current.includes(person.id) ? current.filter((id) => id !== person.id) : [...current, person.id]))}
                    />
                    <Avatar name={person.name?.trim() || roleName(person.role)} className="size-8" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-foreground">{person.name?.trim() || roleName(person.role)}</span>
                      <span className="block text-xs text-muted-foreground">{roleName(person.role)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Everyone eligible for this event is already here.</p>
          )}
          <Button
            type="button"
            size="sm"
            className="w-fit shadow-none"
            disabled={change.busy || selected.length === 0}
            onClick={() =>
              void change.run(async () => {
                await manage.addPeople(thread, selected);
                setSelected([]);
              })
            }
          >
            Add people
          </Button>
        </OverlaySection>

        {change.error ? <p role="alert" className="text-sm text-danger">{change.error}</p> : null}
      </DetailsPanel>
    </>
  );
}

/** Reopens a closed conversation from its closed note. */
export function ReopenConversationButton({ thread, manage }: { thread: ChatThread; manage: EventMessageManage }) {
  const change = useChange();
  return (
    <div className="flex items-center gap-2">
      {change.error ? <span role="alert" className="text-xs text-danger">{change.error}</span> : null}
      <Button type="button" variant="outline" size="sm" className="shadow-none" disabled={change.busy} onClick={() => void change.run(() => manage.setStatus(thread, "open"))}>
        Reopen
      </Button>
    </div>
  );
}
