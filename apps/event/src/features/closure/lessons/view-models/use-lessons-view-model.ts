"use client";

import { useState } from "react";
import { useResource } from "@prism/portal-query";
import { lessonsQuerySchema, type EventCategory } from "@prism/types";
import { lessonsSearch } from "../data/lessons-repository";
import { errorText } from "@prism/ui/error-text";

export function useLessonsViewModel() {
  const [draft, setDraft] = useState("");
  const [text, setText] = useState("");
  const [category, setCategory] = useState<EventCategory | null>(null);
  const query = lessonsQuerySchema.parse({ ...(text ? { q: text } : {}), ...(category ? { category } : {}) });
  const { data, status, error } = useResource(lessonsSearch, query);
  return {
    draft,
    setDraft,
    search: () => setText(draft.trim().slice(0, 200)),
    searched: text,
    category,
    setCategory,
    lessons: data?.items ?? [],
    loading: status === "pending",
    error: status === "error" ? errorText(error, "Couldn't search past lessons. Try again in a moment.") : null,
  };
}
