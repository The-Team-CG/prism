import { defineResource } from "@prism/portal-query";
import type { LessonsQuery } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export const lessonsSearch = defineResource({
  name: "closure.lessons",
  staleMs: 60_000,
  fetch: (query: LessonsQuery, signal: AbortSignal) => pmcmApi.lessons.search({ query }, { signal }),
});
