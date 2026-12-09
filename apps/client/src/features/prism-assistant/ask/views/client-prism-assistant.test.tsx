/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AskPrismChatInput, PortalChatStreamEvent } from "@prism/types";
import { PrismAssistantControl } from "@prism/ui/prism-assistant";

const repository = vi.hoisted(() => ({ askAsClient: vi.fn(), askAsVisitor: vi.fn() }));
vi.mock("../data/prism-assistant-repository", () => repository);

import { ClientPrismAssistant, VisitorPrismAssistant } from "./client-prism-assistant";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const balanceDue = [
  "root = Answer([intro, due, ask, more])",
  `intro = Text("Your balance is due on Jan 5.")`,
  `due = Records("Still to pay", [{id: "pay_2", title: "Balance · Santos-Reyes Wedding", detail: "₱350,000 left · due Jan 5, 2027", flagged: false}])`,
  `ask = Contact("PMCM can confirm if you need more time.")`,
  `more = FollowUps(["How do I report a payment?"])`,
].join("\n");

function stream(...events: PortalChatStreamEvent[]) {
  return (async function* () {
    yield* events;
  })();
}

describe("Ask P.R.I.S.M in the client portal", () => {
  it("opens from the header, answers from the client's records, links to PMCM and keeps the conversation going", async () => {
    repository.askAsClient
      .mockImplementationOnce(() => stream(
        { type: "preview", program: `root = Answer([intro])\nintro = Text("Your balance")` },
        { type: "answer", answer: { program: balanceDue, summary: "Your balance is due on Jan 5.", questionsLeft: 4 } },
      ))
      .mockImplementationOnce(() => stream({ type: "answer", answer: { program: `root = Answer([intro])\nintro = Text("Open Billing and report it with your proof.")`, summary: "Open Billing and report it with your proof.", questionsLeft: 3 } }));

    render(<ClientPrismAssistant><header><PrismAssistantControl /></header></ClientPrismAssistant>);
    fireEvent.click(screen.getByRole("button", { name: "Ask P.R.I.S.M" }));
    const panel = await screen.findByRole("dialog", { name: "Ask P.R.I.S.M" });
    fireEvent.click(within(panel).getByRole("button", { name: "When is my next payment due?" }));

    expect(await within(panel).findByText("Your balance is due on Jan 5.")).toBeTruthy();
    expect(within(panel).getByText("Balance · Santos-Reyes Wedding")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: /Message PMCM/ }).getAttribute("href")).toBe("/dashboard/messages");
    expect(within(panel).getByText("4 questions left this hour")).toBeTruthy();

    fireEvent.click(within(panel).getByRole("button", { name: "How do I report a payment?" }));
    expect(await within(panel).findByText("Open Billing and report it with your proof.")).toBeTruthy();
    const [first, second] = repository.askAsClient.mock.calls.map(([input]) => input as AskPrismChatInput);
    expect(first).toEqual({ question: "When is my next payment due?", history: [] });
    expect(second).toEqual({ question: "How do I report a payment?", history: [{ question: "When is my next payment due?", answer: "Your balance is due on Jan 5." }] });
  });

  it("gives visitors a launcher, sends them to the inquiry form and shows a failed answer plainly", async () => {
    repository.askAsVisitor
      .mockImplementationOnce(() => stream({ type: "answer", answer: { program: `root = Answer([intro, ask])\nintro = Text("PMCM plans and runs events.")\nask = Contact("Tell PMCM about your event.")`, summary: "PMCM plans and runs events.", questionsLeft: 9 } }))
      .mockImplementationOnce(() => (async function* () {
        yield* [];
        throw new Error("P.R.I.S.M can't answer right now. Try again in a few minutes.");
      })());

    render(<VisitorPrismAssistant><main>Landing</main></VisitorPrismAssistant>);
    expect(screen.queryByRole("button", { name: "Ask P.R.I.S.M" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ask P.R.I.S.M" }));
    const panel = await screen.findByRole("dialog", { name: "Ask P.R.I.S.M" });
    await waitFor(() => expect(screen.queryAllByRole("button", { name: "Ask P.R.I.S.M" })).toHaveLength(0));

    fireEvent.click(within(panel).getByRole("button", { name: "What does PMCM do?" }));
    expect(within(await within(panel).findByText(/Tell PMCM about your event/).then((node) => node.closest("div") as HTMLElement)).getByRole("link", { name: /Send an inquiry/ }).getAttribute("href")).toBe("/inquiry");
    expect(within(panel).queryByText(/questions left this hour/)).toBeNull();

    fireEvent.change(within(panel).getByRole("textbox"), { target: { value: "Can you hold a date for me?" } });
    fireEvent.keyDown(within(panel).getByRole("textbox"), { key: "Enter" });
    expect((await within(panel).findByRole("alert")).textContent).toContain("can't answer right now");
  });
});
