import { describe, expect, it } from "vitest";
import { comboboxMatchScore } from "./combobox-match";

describe("combobox search", () => {
  const soundGroup = ["Sound, screens and streaming", "lights", "LED wall"];

  it("ranks a match on the option's own name above a match on its group's search words", () => {
    expect(comboboxMatchScore("Live Streaming", "stream", soundGroup)).toBe(1);
    expect(comboboxMatchScore("Production", "lights", soundGroup)).toBe(0.5);
  });

  it("matches the start of words, case-insensitively, and needs every typed word to match", () => {
    expect(comboboxMatchScore("Food & Beverages", "bev")).toBe(1);
    expect(comboboxMatchScore("Food & Beverages", "FOOD bev")).toBe(1);
    expect(comboboxMatchScore("Food & Beverages", "food lights")).toBe(0);
    expect(comboboxMatchScore("Travel", "light", ["flights"])).toBe(0);
    expect(comboboxMatchScore("Influencers", "food")).toBe(0);
  });
});
