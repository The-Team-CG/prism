"use client";

import { useId, useState } from "react";
import { INQUIRY_CORRECTABLE_FIELDS, INQUIRY_FIELD_LABELS, type CorrectInquiryDetailInput, type InquiryCorrectableField, type PrismInquiry } from "@prism/types";
import { Button } from "@prism/ui/components/button";
import { DatePicker } from "@prism/ui/components/date-picker";
import { Input } from "@prism/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@prism/ui/components/select";
import { INQUIRY_FIELD_CHOICES, inquiryFieldValue } from "../model/inquiry-correction-rules";
import { errorText } from "@prism/ui/error-text";
import { InlineError } from "@prism/ui/components/error-state";
import { RequirementMark } from "@prism/ui/components/field";

const CLEARED = "__cleared__";

function FieldValueInput({ id, field, value, onChange }: { id: string; field: InquiryCorrectableField; value: string; onChange: (value: string) => void }) {
  const choices = INQUIRY_FIELD_CHOICES[field];
  if (field === "eventDate") return <DatePicker id={id} aria-label="New value" value={value} onValueChange={onChange} />;
  if (choices) {
    return (
      <Select value={value || CLEARED} onValueChange={(next) => onChange(next === CLEARED ? "" : next)}>
        <SelectTrigger id={id} className="w-full min-w-0"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={CLEARED}>Not given</SelectItem>
          {choices.map((choice) => <SelectItem key={choice} value={choice}>{choice}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }
  return <Input id={id} value={value} inputMode={field === "expectedGuests" ? "numeric" : undefined} onChange={(event) => onChange(event.target.value)} />;
}

export function InquiryDetailCorrectionForm({
  inquiry,
  onCorrect,
  onDone,
}: {
  inquiry: PrismInquiry;
  onCorrect: (input: CorrectInquiryDetailInput) => Promise<void>;
  onDone: () => void;
}) {
  const id = useId();
  const [field, setField] = useState<InquiryCorrectableField>("eventDate");
  const [value, setValue] = useState(() => inquiryFieldValue(inquiry, "eventDate"));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unchanged = value.trim() === inquiryFieldValue(inquiry, field);

  function chooseField(next: InquiryCorrectableField) {
    setField(next);
    setValue(inquiryFieldValue(inquiry, next));
    setError(null);
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onCorrect({ field, value, reason });
      onDone();
    } catch (caught) {
      setError(errorText(caught, "Could not save the correction."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 rounded-lg border border-border bg-muted/20 p-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-field`} className="text-xs font-medium text-muted-foreground">Detail<RequirementMark requirement="required" /></label>
          <Select value={field} onValueChange={(next) => chooseField(next as InquiryCorrectableField)}>
            <SelectTrigger id={`${id}-field`} className="w-full min-w-0"><SelectValue /></SelectTrigger>
            <SelectContent>
              {INQUIRY_CORRECTABLE_FIELDS.map((option) => <SelectItem key={option} value={option}>{INQUIRY_FIELD_LABELS[option]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-value`} className="text-xs font-medium text-muted-foreground">New value<RequirementMark requirement="required" /></label>
          <FieldValueInput key={field} id={`${id}-value`} field={field} value={value} onChange={setValue} />
        </div>
      </div>
      {field === "eventDate" ? (
        <p className="text-xs text-attention">The event date decides who holds the date first. Change it only after the client confirms the new date.</p>
      ) : null}
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-reason`} className="text-xs font-medium text-muted-foreground">Reason for the correction<RequirementMark requirement="required" /></label>
        <Input id={`${id}-reason`} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Client confirmed by phone" />
      </div>
      <InlineError message={error} className="text-xs" />
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="button" size="sm" disabled={busy || unchanged || !reason.trim()} onClick={() => void save()}>{busy ? "Saving…" : "Save correction"}</Button>
      </div>
    </div>
  );
}
