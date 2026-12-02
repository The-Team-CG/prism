"use client";

import { PrismTwoStepSuggestion } from "@prism/ui/two-step-suggestion";
import { useTwoStepSuggestionViewModel } from "../view-models/use-two-step-suggestion-view-model";

/** Suggests turning on two-step sign-in until it is on or the suggestion is dismissed. */
export function CoordinatorTwoStepSuggestion() {
  const vm = useTwoStepSuggestionViewModel();
  return <PrismTwoStepSuggestion accountId={vm.accountId} enabled={vm.enabled} accountHref={"/coordinator?view=account"} />;
}
