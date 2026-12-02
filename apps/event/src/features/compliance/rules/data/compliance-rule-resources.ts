import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

export const complianceRuleCatalog = defineResource({
  name: "compliance.rule-catalog",
  staleMs: 5 * 60_000,
  fetch: (_actor: "signed-in") => eventApi.compliance.listRules(),
});
