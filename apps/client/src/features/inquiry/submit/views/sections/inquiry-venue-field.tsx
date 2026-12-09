"use client";

import { Autocomplete } from "@prism/ui/components/autocomplete";
import { inquiryCitySuggestions } from "../../model/inquiry-submit-rules";
import { RequirementMark } from "@prism/ui/components/field";

export function InquiryVenueField({ area, value, onChange }: { area: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid content-start gap-2">
      <label htmlFor="venueCity" className="text-sm font-semibold text-foreground">
        Venue or city<RequirementMark requirement="optional" />
      </label>
      <Autocomplete
        id="venueCity"
        value={value}
        onValueChange={onChange}
        suggestions={inquiryCitySuggestions(area, value)}
        suggestionsLabel="City suggestions"
        toggleLabel="Toggle city suggestions"
        aria-describedby="venueCity-hint"
        placeholder={`For example, ${inquiryCitySuggestions(area, "")[0]}`}
        className="h-11 rounded-lg border-border-strong bg-white pl-3.5 pr-11 text-base md:text-base"
        listClassName="bg-white text-base"
        optionClassName="min-h-11 py-2"
      />
      <p id="venueCity-hint" className="text-sm text-muted-foreground">
        Pick a city or type the venue name. A city is enough if the venue is not final.
      </p>
    </div>
  );
}
