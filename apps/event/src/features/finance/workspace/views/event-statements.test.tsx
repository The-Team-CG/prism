/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismBillingStatement } from "@prism/types";
import type { EventStatementRow } from "../model/event-statements";
import { EventStatements } from "./event-statements";

afterEach(cleanup);

const statement = (id: string, number: string, totalAmount: number, sentAt: string | null, lineItems: PrismBillingStatement["lineItems"]) =>
  ({ id, eventId: "evt_1", number, totalAmount, sentAt, lineItems, status: sentAt ? "sent" : "generated", generatedAt: "2026-12-01T00:00:00.000Z" } as PrismBillingStatement);

const rows: EventStatementRow[] = [
  { statement: statement("bill_6", "BS-2026-0006", 246400, null, [{ label: "Gala (Option B)", amount: 220000 }, { label: "12% VAT", amount: 26400 }]), from: "From the signed conforme · proposal v1 (Option B)", sent: false },
  { statement: statement("bill_7", "BS-2026-0007", 8960, null, [{ label: "Extra hour of lights and sound", amount: 8000 }, { label: "12% VAT", amount: 960 }]), from: "From post-event addendum CF-2026-CON4TE-P1", sent: false },
];

describe("an event's statements on the Billing page", () => {
  it("shows each statement with what it bills and that the client has not got it, and sends one or all of them", async () => {
    const onSend = vi.fn(async () => undefined);
    render(<EventStatements rows={rows} busy={false} onSend={onSend} empty="No statement yet." />);

    expect(screen.getByText("From the signed conforme · proposal v1 (Option B)")).toBeTruthy();
    expect(screen.getByRole("list", { name: "What BS-2026-0007 bills" }).textContent).toContain("12% VAT ₱960");
    expect(screen.getAllByText("Not sent: the client cannot see it yet")).toHaveLength(2);

    fireEvent.click(screen.getAllByRole("button", { name: "Send to client" })[1]!);
    expect(onSend).toHaveBeenLastCalledWith("bill_7");

    onSend.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Send all 2" }));
    await waitFor(() => expect(onSend.mock.calls).toEqual([["bill_6"], ["bill_7"]]));
  });

  it("offers sending again once a statement went out, and says when there is none yet", () => {
    const sent = [{ ...rows[0]!, statement: { ...rows[0]!.statement, sentAt: "2026-12-01T05:00:00.000Z" }, sent: true }];
    render(<EventStatements rows={sent} busy={false} onSend={vi.fn()} empty="No statement yet." />);
    expect(screen.getByText(/^Sent Dec 1, 2026$/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send to client" })).toBeNull();
    expect(screen.getByRole("button", { name: "Send again" })).toBeTruthy();
    cleanup();

    render(<EventStatements rows={[]} busy={false} onSend={vi.fn()} empty="No statement yet." />);
    expect(screen.getByText("No statement yet.")).toBeTruthy();
  });
});
