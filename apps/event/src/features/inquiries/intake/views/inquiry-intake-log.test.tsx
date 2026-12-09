/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismInquiry } from "@prism/types";
import { InquiryIntakeLog } from "./inquiry-intake-log";
import { chooseSelectOption } from "../../../../test-utils/radix-select";

const corrections = vi.hoisted(() => ({ history: vi.fn(), correct: vi.fn() }));
vi.mock("@/features/inquiries/detail-corrections/data/inquiry-detail-corrections-repository", () => ({ inquiryDetailCorrectionsRepository: corrections }));
const questions = vi.hoisted(() => ({ list: vi.fn(), ask: vi.fn(), cancel: vi.fn() }));
vi.mock("@/features/inquiries/info-requests/data/inquiry-info-requests-repository", () => ({ inquiryInfoRequestsRepository: questions }));

afterEach(cleanup);

const inquiry = {
  id: "inq_1",
  eventName: "Ayala Summit",
  clientName: "Ana Cruz",
  companyName: "",
  email: "ana@acme.test",
  clientType: "Corporate",
  eventType: "Conference",
  eventDate: "2026-06-18",
  source: "P.R.I.S.M Website",
  status: "new",
  createdAt: "2026-10-01T02:00:00.000Z",
  message: "We need a venue for 200 guests.",
  parallelInquiryIds: [],
  mergeHistory: [],
  duplicate: false,
  previouslyDeclined: false,
} as unknown as PrismInquiry;

function renderLog(onDecline = vi.fn(async () => {}), inquiries = [inquiry], onDetailsChanged = vi.fn()) {
  corrections.history.mockResolvedValue([]);
  questions.list.mockResolvedValue([]);
  render(
    <InquiryIntakeLog
      inquiries={inquiries}
      onDetailsChanged={onDetailsChanged}
      onAccept={vi.fn(async () => {})}
      onPend={vi.fn(async () => {})}
      onDecline={onDecline}
      onMerge={vi.fn(async () => {})}
      onLogOnBehalf={vi.fn(async () => {})}
      busy={false}
    />,
  );
  return onDecline;
}

describe("InquiryIntakeLog decisions", () => {
  it.each([
    { label: "with no reason given", chosen: null, sent: undefined },
    { label: "with a chosen reason", chosen: "Budget Too Low", sent: "Budget Too Low" },
  ])("confirms a decline $label", async ({ chosen, sent }) => {
    const onDecline = renderLog();
    fireEvent.click(screen.getByRole("button", { name: /Ayala Summit/ }));
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));

    const dialog = screen.getByRole("dialog", { name: "Decline inquiry from Ana Cruz?" });
    expect(within(dialog).getByText(/We'll email ana@acme.test to let them know/)).toBeTruthy();
    const confirm = within(dialog).getByRole("button", { name: "Decline inquiry" });
    const reason = within(dialog).getByLabelText(/^Decline reason/);
    expect(reason.textContent).toBe("No reason given");
    expect((confirm as HTMLButtonElement).disabled).toBe(false);

    if (chosen) chooseSelectOption(reason, chosen);
    fireEvent.click(confirm);

    await waitFor(() => expect(onDecline).toHaveBeenCalledWith(expect.objectContaining({ id: "inq_1" }), sent, undefined));
  });

  it("asks for the reason in words when Other is chosen, and sends it with the decline (UAT 3.7)", async () => {
    const onDecline = renderLog();
    fireEvent.click(screen.getByRole("button", { name: /Ayala Summit/ }));
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    const dialog = screen.getByRole("dialog", { name: "Decline inquiry from Ana Cruz?" });
    expect(within(dialog).queryByLabelText(/^Other reason/)).toBeNull();
    chooseSelectOption(within(dialog).getByLabelText(/^Decline reason/), "Other");
    const confirm = within(dialog).getByRole("button", { name: "Decline inquiry" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/^Other reason/), { target: { value: "Venue is outside Metro Manila" } });
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await waitFor(() => expect(onDecline).toHaveBeenCalledWith(expect.objectContaining({ id: "inq_1" }), "Other", "Venue is outside Metro Manila"));
  });

  it("names the event date as a calendar date and shows a status update only when one exists", () => {
    renderLog();
    fireEvent.click(screen.getByRole("button", { name: /Ayala Summit/ }));

    expect(screen.getAllByText("Jun 18, 2026").length).toBeGreaterThan(0);
    expect(screen.queryByText("2026-06-18")).toBeNull();
    expect(screen.queryByText("Status updated")).toBeNull();
    expect(screen.getByRole("button", { name: "Put on hold" })).toBeTruthy();
  });
});

describe("InquiryIntakeLog review panel", () => {
  const structured = {
    ...inquiry,
    eventDate: "2051-06-18",
    phone: "+63 917 123 4567",
    expectedGuests: 200,
    venueCity: "Tagaytay",
    venueArea: "Out of town",
    venueStatus: "Shortlisted",
    budgetRange: "PHP 500k-1M",
    replyPriority: "Urgent",
    message: "Phone: +63 917 123 4567\nExpected guests: 200\n\nClient notes:\nWe need a stage.",
  } as PrismInquiry;

  it("puts the ask, the checks and one-tap contact first, with the client's own words", () => {
    renderLog(undefined, [structured]);
    fireEvent.click(screen.getByRole("button", { name: /Ayala Summit/ }));

    expect(screen.getByText(/^Reply (by|was due)/)).toBeTruthy();
    expect(screen.getByText("The event is 24 years away. Check the year with the client.")).toBeTruthy();
    const ask = screen.getByRole("heading", { name: "The ask" }).closest("section")!;
    expect(within(ask).getByText("200")).toBeTruthy();
    expect(within(ask).getByText("Tagaytay, Out of town · shortlisted")).toBeTruthy();
    expect(within(ask).getByText("We need a stage.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Call Ana/ }).getAttribute("href")).toBe("tel:+639171234567");
    expect(screen.getByRole("link", { name: /Email/ }).getAttribute("href")).toMatch(/^mailto:ana@acme\.test\?subject=/);
  });

  it("corrects a detail with a reason and refreshes the inquiry", async () => {
    const onDetailsChanged = vi.fn();
    corrections.correct.mockResolvedValue({});
    renderLog(undefined, [structured], onDetailsChanged);
    fireEvent.click(screen.getByRole("button", { name: /Ayala Summit/ }));
    fireEvent.click(screen.getByRole("button", { name: "Correct a detail" }));

    expect(screen.getByText(/decides who holds the date first/)).toBeTruthy();
    chooseSelectOption(screen.getByLabelText("Detail"), "Guests");
    fireEvent.change(screen.getByLabelText("New value"), { target: { value: "250" } });
    const save = screen.getByRole("button", { name: "Save correction" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason for the correction"), { target: { value: "Client added a team" } });
    fireEvent.click(save);

    await waitFor(() => expect(onDetailsChanged).toHaveBeenCalled());
    expect(corrections.correct).toHaveBeenCalledWith("inq_1", { field: "expectedGuests", value: "250", reason: "Client added a team" });
  });

  it("asks the client for what is missing, then shows PMCM is waiting and can withdraw", async () => {
    const onDetailsChanged = vi.fn();
    const open = { id: "iqr_1", inquiryId: "inq_1", fields: ["phone", "budgetRange"], note: "Which hall?", status: "open", askedBy: "Mara PMCM", askedAt: "2026-10-02T02:00:00.000Z", remindedAt: null, answeredAt: null, answerMessage: "", expiresAt: "2026-10-16T02:00:00.000Z" };
    questions.ask.mockResolvedValue(open);
    questions.cancel.mockResolvedValue({ ...open, status: "cancelled" });
    renderLog(undefined, [{ ...structured, phone: null, budgetRange: "TBD / Flexible" } as unknown as PrismInquiry], onDetailsChanged);
    fireEvent.click(screen.getByRole("button", { name: /Ayala Summit/ }));
    const section = screen.getByRole("heading", { name: "Ask the client" }).closest("section")!;
    fireEvent.click(within(section).getByRole("button", { name: "Ask the client" }));

    expect(within(section).getByRole("checkbox", { name: "Phone" }).getAttribute("aria-checked")).toBe("true");
    expect(within(section).getByRole("checkbox", { name: "Budget" }).getAttribute("aria-checked")).toBe("true");
    expect(within(section).getByRole("checkbox", { name: "Guests" }).getAttribute("aria-checked")).toBe("false");
    expect(within(section).getByRole("checkbox", { name: "Event date" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(within(section).getByRole("checkbox", { name: "Event date" }));
    fireEvent.change(within(section).getByLabelText("Anything else to ask"), { target: { value: "Which hall?" } });
    questions.list.mockResolvedValue([open]);
    fireEvent.click(within(section).getByRole("button", { name: "Send questions" }));

    await waitFor(() => expect(within(section).getByText("Waiting for the client")).toBeTruthy());
    expect(questions.ask).toHaveBeenCalledWith("inq_1", { fields: ["phone", "budgetRange"], note: "Which hall?" });
    expect(onDetailsChanged).toHaveBeenCalled();
    expect(within(section).getByText("Asked about phone, budget")).toBeTruthy();

    questions.list.mockResolvedValue([{ ...open, status: "cancelled" }]);
    fireEvent.click(within(section).getByRole("button", { name: "Withdraw questions" }));
    await waitFor(() => expect(within(section).getByRole("button", { name: "Ask the client" })).toBeTruthy());
    expect(questions.cancel).toHaveBeenCalledWith("inq_1", "iqr_1");
  });

  it("shows the client's answer and says the list is waiting on the client", async () => {
    questions.list.mockResolvedValue([{ id: "iqr_2", inquiryId: "inq_1", fields: ["expectedGuests"], note: "", status: "answered", askedBy: "Mara PMCM", askedAt: "2026-10-02T02:00:00.000Z", remindedAt: null, answeredAt: "2026-10-03T02:00:00.000Z", answerMessage: "Closer to 250 now.", expiresAt: "2026-10-16T02:00:00.000Z" }]);
    render(
      <InquiryIntakeLog inquiries={[{ ...structured, waitingForClientSince: "2026-10-02T02:00:00.000Z" } as PrismInquiry]} onDetailsChanged={vi.fn()} onAccept={vi.fn(async () => {})} onPend={vi.fn(async () => {})} onDecline={vi.fn(async () => {})} onMerge={vi.fn(async () => {})} onLogOnBehalf={vi.fn(async () => {})} busy={false} />,
    );
    expect(screen.getAllByText(/^Waiting for client since/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Ayala Summit/ }));
    expect(screen.getByText(/^Waiting for the client since/)).toBeTruthy();
    expect(await screen.findByText(/Closer to 250 now\./)).toBeTruthy();
  });
});

describe("InquiryIntakeLog log-on-behalf form", () => {
  it("starts with channel and referral source unset and says what Save still needs", () => {
    renderLog();
    fireEvent.click(screen.getByRole("button", { name: "Log inquiry" }));

    const dialog = screen.getByRole("dialog", { name: "Log inquiry on behalf" });
    expect(within(dialog).getByLabelText(/^Channel/).textContent).toBe("Select…");
    expect(within(dialog).getByLabelText(/^Referral source/).textContent).toBe("Select…");
    expect((within(dialog).getByRole("button", { name: "Save inquiry" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByText(/Fill in Client name, Email, Event name/)).toBeTruthy();
  });

  it("tells an empty log from a filtered one and clears the filters back to every inquiry", () => {
    renderLog(undefined, []);
    expect(screen.getByText("No inquiries yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    cleanup();

    renderLog();
    fireEvent.change(screen.getByPlaceholderText("Search event, client or email…"), { target: { value: "no such event" } });
    expect(screen.getByText("No inquiries match these filters")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByRole("button", { name: /Ayala Summit/ })).toBeTruthy();
    expect((screen.getByPlaceholderText("Search event, client or email…") as HTMLInputElement).value).toBe("");
  });
});
