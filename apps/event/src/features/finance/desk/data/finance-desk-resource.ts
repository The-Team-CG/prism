import { defineResource } from "@prism/portal-query";
import { eventApi } from "@/lib/prism-api";

export const financeDesk = defineResource({
  name: "finance.desk",
  staleMs: 15_000,
  fetch: (_key: "signed-in", signal) => eventApi.commercial.financeDesk({ signal }),
});
