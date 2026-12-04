import { describe, expect, it } from "vitest";
import { eventCategoryOf } from "./event-categories.js";
import { INQUIRY_EVENT_TYPES } from "./file-requirement-inputs.js";

describe("event categories", () => {
  it("files every inquiry form choice under a category, ignoring case and spacing", () => {
    expect(INQUIRY_EVENT_TYPES.map((choice) => [choice, eventCategoryOf(choice)])).toEqual([
      ["Corporate event", "corporate"],
      ["Conference", "corporate"],
      ["Gala", "gala"],
      ["Product launch", "activation"],
      ["Private celebration", "celebration"],
      ["Training or workshop", "corporate"],
      ["Other", "other"],
    ]);
    expect(eventCategoryOf("  private CELEBRATION ")).toBe("celebration");
  });

  it("reads the free text a client types under Other, and falls back to other", () => {
    expect(eventCategoryOf("Company anniversary dinner")).toBe("celebration");
    expect(eventCategoryOf("Mall roadshow")).toBe("activation");
    expect(eventCategoryOf("Charity fun run")).toBe("public");
    expect(eventCategoryOf("Awards night")).toBe("gala");
    expect(eventCategoryOf("Wedding reception")).toBe("other");
    expect(eventCategoryOf("")).toBe("other");
    expect(eventCategoryOf(null)).toBe("other");
  });
});
