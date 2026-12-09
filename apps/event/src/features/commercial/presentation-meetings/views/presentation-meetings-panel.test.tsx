/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pickDateTime } from "@/test-support/picker-test-utils";
import { chooseSelectOption } from "@/test-support/select-test-utils";

const repository = vi.hoisted(() => ({
  list: vi.fn(),
  propose: vi.fn(async () => ({})),
  outcome: vi.fn(),
}));
vi.mock("../data/presentation-meetings-repository", () => ({ presentationMeetingsRepository: repository }));

import { PresentationMeetingsPanel } from "./presentation-meetings-panel";

async function offerTwoTimes() {
  const times = screen.getAllByLabelText(/Time option/);
  pickDateTime(times[0]!, 10, "10:00 AM");
  pickDateTime(times[1]!, 11, "2:00 PM");
  fireEvent.click(screen.getByRole("button", { name: "Send times to the client" }));
  await waitFor(() => expect(repository.propose).toHaveBeenCalled());
  return (repository.propose.mock.calls.at(-1) as unknown as [string, Record<string, unknown>])[1];
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PresentationMeetingsPanel (UAT 7.6)", () => {
  it("sends the chosen platform and the pasted link, with no option to have P.R.I.S.M create the meeting", async () => {
    repository.list.mockResolvedValue({ meetings: [], atRisk: false });
    render(<PresentationMeetingsPanel eventId="evt_1" />);

    expect(await screen.findByLabelText("Zoom meeting link")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();

    chooseSelectOption(screen.getByLabelText("Platform"), "Google Meet");
    fireEvent.change(screen.getByLabelText("Google Meet meeting link"), { target: { value: "https://meet.google.com/abc-defg-hij" } });
    const sent = await offerTwoTimes();
    expect(sent).toMatchObject({ platform: "google_meet", meetingLink: "https://meet.google.com/abc-defg-hij" });
    expect(sent).not.toHaveProperty("createZoomMeeting");
  });
});
