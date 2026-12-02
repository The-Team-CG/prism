/** @vitest-environment jsdom */
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useRoundTimeShare } from "./round-time-share";

describe("useRoundTimeShare", () => {
  it("takes the first count of a round as its length, shrinks from there, and starts over on the next round", () => {
    const { result, rerender } = renderHook(({ round, seconds }) => useRoundTimeShare(round, seconds), { initialProps: { round: "r1", seconds: 20 as number | null } });
    expect(result.current).toBe(1);
    rerender({ round: "r1", seconds: 5 });
    expect(result.current).toBe(0.25);
    rerender({ round: "r2", seconds: 30 });
    expect(result.current).toBe(1);
    rerender({ round: "r2", seconds: null });
    expect(result.current).toBeNull();
  });
});
