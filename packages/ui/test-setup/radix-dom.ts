if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (typeof HTMLElement !== "undefined") {
  const prototype = HTMLElement.prototype as Partial<Record<"hasPointerCapture" | "releasePointerCapture" | "scrollIntoView", unknown>>;
  if (!prototype.hasPointerCapture) prototype.hasPointerCapture = () => false;
  if (!prototype.releasePointerCapture) prototype.releasePointerCapture = () => {};
  if (!prototype.scrollIntoView) prototype.scrollIntoView = () => {};
}
