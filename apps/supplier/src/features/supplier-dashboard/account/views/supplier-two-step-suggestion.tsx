"use client";

import { PrismTwoStepSuggestion } from "@prism/ui/two-step-suggestion";
import { useTwoStepSuggestionViewModel } from "../view-models/use-two-step-suggestion-view-model";

export function SupplierTwoStepSuggestion() {
  const vm = useTwoStepSuggestionViewModel();
  return <PrismTwoStepSuggestion accountId={vm.accountId} enabled={vm.enabled} accountHref={"/dashboard/account"} />;
}
