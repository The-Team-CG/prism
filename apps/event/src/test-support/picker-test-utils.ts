import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vitest";

export const PICKER_TEST_TIMEOUT_MS = 20_000;

export function pickDateTime(trigger: HTMLElement, day: number, time: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-01T12:00:00"));
  try {
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`October ${day}(st|nd|rd|th)?, 2026`) }));
    fireEvent.click(screen.getByRole("option", { name: time }));
  } finally {
    vi.useRealTimers();
  }
}

export function pickColor(trigger: HTMLElement, hex: string) {
  fireEvent.click(trigger);
  fireEvent.change(screen.getByLabelText("Hex code"), { target: { value: hex } });
  fireEvent.click(trigger);
}
