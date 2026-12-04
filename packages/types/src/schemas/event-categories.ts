import { z } from "zod";
import { INQUIRY_EVENT_TYPES } from "./file-requirement-inputs.js";

export const EVENT_CATEGORIES = ["corporate", "activation", "celebration", "public", "gala", "other"] as const;
export const eventCategorySchema = z.enum(EVENT_CATEGORIES);
export type EventCategory = z.infer<typeof eventCategorySchema>;

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  corporate: "Corporate meetings",
  activation: "Launches and activations",
  celebration: "Private celebrations",
  public: "Concerts and public events",
  gala: "Galas and awards",
  other: "Other events",
};

type InquiryEventType = (typeof INQUIRY_EVENT_TYPES)[number];

const INQUIRY_CHOICE_CATEGORIES: Record<InquiryEventType, EventCategory> = {
  "Corporate event": "corporate",
  Conference: "corporate",
  Gala: "gala",
  "Product launch": "activation",
  "Private celebration": "celebration",
  "Training or workshop": "corporate",
  Other: "other",
};

const FREE_TEXT_KEYWORDS: ReadonlyArray<readonly [EventCategory, readonly string[]]> = [
  ["celebration", ["celebration", "birthday", "anniversary", "christening", "baptism", "party", "reunion"]],
  ["corporate", ["corporate", "conference", "seminar", "summit", "meeting", "convention", "town hall", "forum", "training", "workshop"]],
  ["activation", ["launch", "activation", "exhibit", "expo", "trade show", "roadshow", "pop-up"]],
  ["public", ["concert", "festival", "fun run", "marathon", "sports", "fair", "parade"]],
  ["gala", ["gala", "award", "ball", "dinner"]],
];

export function eventCategoryOf(eventType: string | null | undefined): EventCategory {
  const value = (eventType ?? "").trim().toLowerCase();
  if (!value) return "other";
  const choice = INQUIRY_EVENT_TYPES.find((label) => label.toLowerCase() === value);
  if (choice) return INQUIRY_CHOICE_CATEGORIES[choice];
  const match = FREE_TEXT_KEYWORDS.find(([, keywords]) => keywords.some((keyword) => value.includes(keyword)));
  return match?.[0] ?? "other";
}
