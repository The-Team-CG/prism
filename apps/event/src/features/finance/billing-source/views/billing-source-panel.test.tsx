/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismBillingSource, PrismBillingStatement } from "@prism/types";
import { BillingSourcePanel } from "./billing-source-panel";

afterEach(cleanup);

function renderPanel(onCreate: (input: unknown) => Promise<boolean>) {
  render(
    <BillingSourcePanel
      eventName="Gala"
      billingSources={[]}
      proposalDocuments={[]}
      busy={false}
      onCreate={onCreate}
      onApprove={vi.fn()}
      onGenerate={vi.fn()}
    />,
  );
  return {
    amount: screen.getByLabelText("Amount (PHP)") as HTMLInputElement,
    create: screen.getByRole("button", { name: "Add to bill" }),
  };
}

describe("BillingSourcePanel", () => {
  it("blocks amounts the shared contract rejects and says why", () => {
    const onCreate = vi.fn();
    const { amount, create } = renderPanel(onCreate);

    fireEvent.change(amount, { target: { value: "125000.50" } });

    expect((create as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("whole peso amount");
  });

  it("submits the parsed contract and keeps the entered amount when creation fails", async () => {
    const onCreate = vi.fn(async () => false);
    const { amount, create } = renderPanel(onCreate);

    fireEvent.change(amount, { target: { value: "100000" } });
    fireEvent.click(create);

    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
      sourceLabel: "Gala approved proposal",
      lineItems: [{ label: "Approved event package", amount: 100000 }],
    })));
    expect(amount.value).toBe("100000");
  });

  it("bills several line items, showing their total, and sends each one", async () => {
    const onCreate = vi.fn(async () => true);
    const { amount, create } = renderPanel(onCreate);

    fireEvent.change(amount, { target: { value: "240000" } });
    fireEvent.click(screen.getByRole("button", { name: /Add line item/ }));
    fireEvent.change(screen.getByLabelText("Line item 2"), { target: { value: "Live operations crew" } });
    fireEvent.change(screen.getByLabelText("Amount 2 (PHP)"), { target: { value: "120000" } });

    expect(screen.getByText("Total ₱360,000")).toBeTruthy();
    fireEvent.click(create);
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
      lineItems: [{ label: "Approved event package", amount: 240000 }, { label: "Live operations crew", amount: 120000 }],
    })));
  });

  it("sends the default 50/50 terms with no override", async () => {
    const onCreate = vi.fn(async (_input: unknown) => true);
    const { amount, create } = renderPanel(onCreate);

    fireEvent.change(amount, { target: { value: "100000" } });
    fireEvent.click(create);

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    const sent = onCreate.mock.calls[0]?.[0] as { paymentSchedule: unknown[]; paymentTermsPolicy?: string };
    expect(sent.paymentSchedule).toEqual([{ label: "Downpayment", percentage: 50 }, { label: "Balance", percentage: 50 }]);
    expect(sent.paymentTermsPolicy).toBeUndefined();
  });

  it("sends a custom three-milestone split and blocks totals that are not 100", async () => {
    const onCreate = vi.fn(async (_input: unknown) => true);
    const { amount, create } = renderPanel(onCreate);
    fireEvent.change(amount, { target: { value: "100000" } });

    fireEvent.click(screen.getByRole("button", { name: "Add milestone" }));
    expect((screen.getByRole("button", { name: "Add milestone" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Milestone 1 percent"), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText("Milestone 2 percent"), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText("Milestone 3 name"), { target: { value: "Final" } });
    fireEvent.change(screen.getByLabelText("Milestone 3 percent"), { target: { value: "10" } });
    expect(screen.getByRole("status").textContent).toBe("Milestones total 95%; they must total 100%.");
    expect((create as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Milestone 3 percent"), { target: { value: "15" } });
    fireEvent.click(create);

    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(1));
    expect((onCreate.mock.calls[0]?.[0] as { paymentSchedule: unknown[] }).paymentSchedule).toEqual([
      { label: "Downpayment", percentage: 60 },
      { label: "Balance", percentage: 25 },
      { label: "Final", percentage: 15 },
    ]);
  });

  it("needs a repeat-client reason before a downpayment under 50% can be created, then sends the override", async () => {
    const onCreate = vi.fn(async (_input: unknown) => true);
    const { amount, create } = renderPanel(onCreate);
    fireEvent.change(amount, { target: { value: "100000" } });

    fireEvent.change(screen.getByLabelText("Milestone 1 percent"), { target: { value: "30" } });
    fireEvent.change(screen.getByLabelText("Milestone 2 percent"), { target: { value: "70" } });
    expect((create as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/Repeat-client reason/), { target: { value: "Long-standing client, agreed by PMCM" } });
    fireEvent.click(create);

    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
      paymentTermsPolicy: "repeat_client_override",
      paymentTermsOverrideReason: "Long-standing client, agreed by PMCM",
    })));
  });

  it("lists only what is still to be billed: a source already on a statement shows as that statement instead", () => {
    const billed = { id: "src_billed", eventId: "evt_1", sourceLabel: "Signed conforme · proposal v1", status: "approved", totalAmount: 246400, lineItems: [] } as unknown as PrismBillingSource;
    const draft = { id: "src_draft", eventId: "evt_1", sourceLabel: "Extra AV rental", status: "draft", totalAmount: 12000, lineItems: [{ label: "AV", amount: 12000 }] } as unknown as PrismBillingSource;
    const issued: PrismBillingStatement = {
      id: "bill_1", eventId: "evt_1", sourceId: "src_billed", number: "BS-2026-0001", clientName: "Ana", clientContact: "ana@example.test",
      eventName: "Gala", lineItems: [], paymentSchedule: [], paymentMethods: [], totalAmount: 246400,
      pdfUrl: "", status: "issued", generatedAt: "2026-05-01T00:00:00.000Z",
    };
    const onApprove = vi.fn(async () => undefined);
    render(
      <BillingSourcePanel
        eventName="Gala"
        billingSources={[billed, draft]}
        statements={[issued]}
        proposalDocuments={[]}
        busy={false}
        onCreate={vi.fn()}
        onApprove={onApprove}
        onGenerate={vi.fn()}
      />,
    );

    const waiting = screen.getByRole("list", { name: "Waiting to be billed" });
    expect(waiting.textContent).toContain("Extra AV rental");
    expect(waiting.textContent).toContain("Waiting for approval");
    expect(waiting.textContent).not.toContain("Signed conforme");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onApprove).toHaveBeenCalledWith("src_draft");
  });
});
