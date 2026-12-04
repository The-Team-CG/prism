/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { PrismLesson } from "@prism/types";
import { LessonCard } from "./lessons-view";

const lesson: PrismLesson = {
  eventId: "evt_gala",
  eventName: "Harbor Gala",
  eventDate: "2026-10-01T10:00:00.000Z",
  category: "gala",
  summary: "Smooth program overall.",
  snippet: "Guests queued at <<registration>>; open a second <<registration>> desk",
  highlights: ["Guests praised the string quartet"],
  risks: ["Generator backup"],
};

describe("LessonCard", () => {
  it("marks the words that matched and says what went well and what to watch for", () => {
    const { container } = render(<ul><LessonCard lesson={lesson} /></ul>);

    expect([...container.querySelectorAll("mark")].map((mark) => mark.textContent)).toEqual(["registration", "registration"]);
    expect(screen.getByText(/Galas and awards/)).toBeTruthy();
    expect(screen.getByText("Went well: Guests praised the string quartet")).toBeTruthy();
    expect(screen.getByText("Watch for: Generator backup")).toBeTruthy();
  });

  it("shows the report summary when the list is not a search", () => {
    render(<ul><LessonCard lesson={{ ...lesson, snippet: null, highlights: [], risks: [] }} /></ul>);

    expect(screen.getByText("Smooth program overall.")).toBeTruthy();
    expect(screen.queryByText(/Went well/)).toBeNull();
  });
});
