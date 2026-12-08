"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@prism/ui/components/button";
import { formatPortalDateTime } from "@prism/ui/format-date";
import {
  PRESENTATION_MEETING_PLATFORMS,
  PRESENTATION_MEETING_PLATFORM_LABELS,
  presentationMeetingIcs,
  meetingLinkPlatform,
  type PresentationMeetingPlatform,
  type PrismPresentationMeeting,
  type PrismPresentationMeetings,
} from "@prism/types";
import { presentationMeetingsRepository } from "../data/presentation-meetings-repository";
import { errorText } from "@prism/ui/error-text";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { DateTimePicker } from "@prism/ui/components/date-time-picker";

const field = "mt-1 block w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm";

const LINK_PLACEHOLDERS: Record<PresentationMeetingPlatform, string> = {
  zoom: "https://us02web.zoom.us/j/…",
  google_meet: "https://meet.google.com/…",
  teams: "https://teams.microsoft.com/l/meetup-join/…",
};

export function downloadIcs(meeting: PrismPresentationMeeting) {
  const ics = presentationMeetingIcs(meeting);
  if (!ics) return;
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "presentation.ics";
  link.click();
  URL.revokeObjectURL(url);
}

export function PresentationMeetingsPanel({ eventId }: { eventId: string }) {
  const [data, setData] = useState<PrismPresentationMeetings>({ meetings: [], atRisk: false });
  const [title, setTitle] = useState("Proposal presentation");
  const [platform, setPlatform] = useState<PresentationMeetingPlatform>("zoom");
  const [link, setLink] = useState("");
  const [slots, setSlots] = useState<string[]>(["", ""]);
  const [minutes, setMinutes] = useState("60");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setData(await presentationMeetingsRepository.list(eventId)); } catch { setData({ meetings: [], atRisk: false }); }
  }, [eventId]);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try { await action(); await load(); } catch (caught) { setError(errorText(caught, "Could not save.")); }
  }

  const propose = () => run(() => presentationMeetingsRepository.propose(eventId, {
    title, platform, ...(link.trim() ? { meetingLink: link.trim() } : {}),
    slots: slots.filter(Boolean).map((start) => {
      const startsAt = new Date(start);
      return { startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + Number(minutes) * 60_000).toISOString() };
    }),
  }));

  return (
    <section className="rounded-lg border border-border bg-card p-5 text-sm">
      <h2 className="text-lg font-semibold">Presentation meeting</h2>
      {data.atRisk ? <p role="alert" className="mt-2 rounded-md bg-destructive/10 px-3 py-2 text-destructive">At risk: the client missed the last two presentations.</p> : null}
      <InlineError message={error} className="mt-2" />
      <ul className="mt-3 space-y-2">
        {data.meetings.map((meeting) => (
          <MeetingItem key={meeting.id} meeting={meeting} onOutcome={(outcome) => void run(() => presentationMeetingsRepository.outcome(eventId, meeting.id, { outcome }))} />
        ))}
      </ul>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <label><span>Title<RequirementMark requirement="required" /></span><input value={title} onChange={(event) => setTitle(event.target.value)} className={field} /></label>
        <label><span>Platform<RequirementMark requirement="required" /></span>
          <Select value={platform} onValueChange={(value) => setPlatform(value as PresentationMeetingPlatform)}>
            <SelectTrigger className="mt-1 h-9 bg-background"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PRESENTATION_MEETING_PLATFORMS.map((value) => <SelectItem key={value} value={value}>{PRESENTATION_MEETING_PLATFORM_LABELS[value]}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <label><span>{PRESENTATION_MEETING_PLATFORM_LABELS[platform]} meeting link<RequirementMark requirement="optional" /></span><input value={link} onChange={(event) => setLink(event.target.value)} placeholder={LINK_PLACEHOLDERS[platform]} className={field} /></label>
        {slots.map((slot, index) => (
          <label key={index}><span>Time option {index + 1}<RequirementMark requirement="required" /></span><DateTimePicker value={slot} onValueChange={(value) => setSlots(slots.map((item, itemIndex) => itemIndex === index ? value : item))} className="mt-1" /></label>
        ))}
        <label><span>Length (minutes)<RequirementMark requirement="required" /></span><input type="number" min={15} max={240} value={minutes} onChange={(event) => setMinutes(event.target.value)} className={field} /></label>
      </div>
      <div className="mt-3 flex gap-2">
        {slots.length < 4 ? <button type="button" onClick={() => setSlots([...slots, ""])} className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold">Add a time</button> : null}
        <Button type="button" size="sm" disabled={slots.filter(Boolean).length < 2} onClick={() => void propose()}>{data.meetings.length ? "Send new times" : "Send times to the client"}</Button>
      </div>
    </section>
  );
}

function MeetingItem({ meeting, onOutcome }: { meeting: PrismPresentationMeetings["meetings"][number]; onOutcome: (outcome: "attended" | "no_show") => void }) {
  const platform = meetingLinkPlatform(meeting.meetingLink);
  return (
    <li className="rounded-md border border-border p-3">
      <p className="font-semibold">{meeting.title} · {meeting.status.replace("_", " ")}{platform ? ` · ${PRESENTATION_MEETING_PLATFORM_LABELS[platform]}` : ""}</p>
      <p className="text-xs text-muted-foreground">{meeting.chosen ? `Booked for ${formatPortalDateTime(meeting.chosen.startsAt)}` : `Offered: ${meeting.slots.map((slot) => formatPortalDateTime(slot.startsAt)).join(" · ")}`}</p>
      {meeting.meetingLink ? <a href={meeting.meetingLink} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary">Meeting link</a> : null}
      {meeting.status === "scheduled" ? (
        <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
          <button type="button" onClick={() => downloadIcs(meeting)} className="text-primary">Calendar file</button>
          <button type="button" onClick={() => onOutcome("attended")} className="text-primary">Held</button>
          <button type="button" onClick={() => onOutcome("no_show")} className="text-destructive">Client did not attend</button>
        </div>
      ) : null}
    </li>
  );
}
