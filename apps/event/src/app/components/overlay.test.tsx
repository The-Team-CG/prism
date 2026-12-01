/** @vitest-environment jsdom */
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog, DetailsPanel, FocusPage, FormDialog } from "@prism/ui/overlay";

function setWideScreen(wide: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: wide, media: query, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => setWideScreen(true));
afterEach(cleanup);

function PaymentForm({ onSubmit, canSubmit = true, dirty = false, onOpenChange = vi.fn() }: { onSubmit: () => void; canSubmit?: boolean; dirty?: boolean; onOpenChange?: (open: boolean) => void }) {
  return (
    <FormDialog open onOpenChange={onOpenChange} title="Record payment" submitLabel="Record payment" canSubmit={canSubmit} dirty={dirty}
      onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <label>Amount received<input name="amount" /></label>
    </FormDialog>
  );
}

describe("FormDialog", () => {
  it("starts in the first field and sends with Ctrl/⌘ Enter, but not while it cannot be sent", () => {
    const onSubmit = vi.fn();
    const { unmount } = render(<PaymentForm onSubmit={onSubmit} />);
    const amount = screen.getByLabelText("Amount received");
    expect(document.activeElement).toBe(amount);
    fireEvent.keyDown(amount, { key: "Enter", ctrlKey: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    unmount();

    const blocked = vi.fn();
    render(<PaymentForm onSubmit={blocked} canSubmit={false} />);
    fireEvent.keyDown(screen.getByLabelText("Amount received"), { key: "Enter", metaKey: true });
    expect(blocked).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Record payment" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("asks before throwing away unsaved changes instead of closing", () => {
    const onOpenChange = vi.fn();
    render(<PaymentForm onSubmit={vi.fn()} dirty onOpenChange={onOpenChange} />);
    fireEvent.keyDown(screen.getByLabelText("Amount received"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("Discard your changes?");
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("FormDialog success moment", () => {
  function SendForm({ fail = false }: { fail?: boolean }) {
    const [open, setOpen] = useState(true);
    return (
      <FormDialog open={open} onOpenChange={setOpen} title="Tell PMCM you paid" submitLabel="Send to PMCM"
        success={{ title: "Sent to PMCM", description: "₱604,800 for HIMAP Year End Party." }}
        error={fail ? "No signal." : null}
        onSubmit={(event) => { event.preventDefault(); if (!fail) setOpen(false); }}>
        <label>Reference<input /></label>
      </FormDialog>
    );
  }

  it("shows a check once a send goes through, but not after Cancel or a failed send", () => {
    const { unmount } = render(<SendForm />);
    fireEvent.click(screen.getByRole("button", { name: "Send to PMCM" }));
    expect(screen.getByRole("dialog", { name: "Sent to PMCM" }).textContent).toContain("₱604,800");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();

    render(<SendForm />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "Sent to PMCM" })).toBeNull();
    cleanup();

    render(<SendForm fail />);
    fireEvent.click(screen.getByRole("button", { name: "Send to PMCM" }));
    expect(screen.getByRole("dialog", { name: "Tell PMCM you paid" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Sent to PMCM" })).toBeNull();
  });
});

describe("ConfirmDialog", () => {
  it("starts on Cancel when something is lost, and runs the named action", () => {
    const onAction = vi.fn();
    render(<ConfirmDialog open onOpenChange={vi.fn()} title="Archive HIMAP Word Scramble?" actionLabel="Archive game" tone="danger" onAction={onAction} />);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Archive game" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe("DetailsPanel", () => {
  function CalendarWithPanel({ onPick }: { onPick: () => void }) {
    const [open, setOpen] = useState(true);
    return (
      <>
        <button type="button" onClick={onPick}>Dec 4 balance</button>
        <DetailsPanel open={open} onOpenChange={setOpen} title="Balance · HIMAP Year End Party" footer={<button type="button">Open billing</button>}>
          <p>₱604,800 due Dec 4</p>
        </DetailsPanel>
      </>
    );
  }

  it("leaves the page usable on wide screens, so picking another record works with the panel open", () => {
    const onPick = vi.fn();
    render(<CalendarWithPanel onPick={onPick} />);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Dec 4 balance" }));
    fireEvent.click(screen.getByRole("button", { name: "Dec 4 balance" }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Balance · HIMAP Year End Party" })).toBeTruthy();
  });

  it("covers the page on phones", async () => {
    setWideScreen(false);
    render(<CalendarWithPanel onPick={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Dec 4 balance", hidden: true }).closest("[aria-hidden=true]")).toBeTruthy());
  });
});

describe("FocusPage", () => {
  it("shows what the other side receives beside the editor, and asks before discarding", () => {
    const onClose = vi.fn();
    render(
      <FocusPage open onClose={onClose} title="Issue addendum" context="HIMAP Year End Party" dirty
        primaryAction={<button type="submit">Sign and send</button>} preview={<p>Contract price ₱1,227,600</p>} previewLabel="What the client signs">
        <label>Title<input /></label>
      </FocusPage>,
    );
    expect(screen.getByRole("complementary", { name: "What the client signs" }).textContent).toContain("₱1,227,600");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
