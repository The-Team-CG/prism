import { describe, expect, it } from "vitest";
import { lessonSnippetParts } from "./lessons.js";

describe("lessonSnippetParts", () => {
  it("splits the search snippet into plain text and matched words", () => {
    expect(lessonSnippetParts("Guests waited at <<registration>> for 40 minutes; add a second <<registration>> desk")).toEqual([
      { text: "Guests waited at ", match: false },
      { text: "registration", match: true },
      { text: " for 40 minutes; add a second ", match: false },
      { text: "registration", match: true },
      { text: " desk", match: false },
    ]);
    expect(lessonSnippetParts("No match markers")).toEqual([{ text: "No match markers", match: false }]);
  });
});
