import { fireEvent, screen } from "@testing-library/react";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

export function openSelect(trigger: HTMLElement): void {
  fireEvent.keyDown(trigger, { key: "Enter" });
}

export function chooseSelectOption(trigger: HTMLElement, option: string | RegExp): void {
  openSelect(trigger);
  fireEvent.click(screen.getByRole("option", { name: option }));
}
