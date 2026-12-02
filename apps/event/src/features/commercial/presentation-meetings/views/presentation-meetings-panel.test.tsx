/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const repository = vi.hoisted(() => ({
  list: vi.fn(),
  propose: vi.fn(async () => ({})),
  outcome: vi.fn(),
}));
vi.mock("../data/presentation-meetings-repository", () => ({ presentationMeetingsRepository: repository }));

import { PresentationMeetingsPanel } from "./presentation-meetings-panel";

async function offerTwoTimes() {
  const times = screen.getAllByLabelText(/Time option/);
  fireEvent.change(times[0]!, { target: { value: "2027-01-10T10:00" } });
  fireEvent.change(times[1]!, { target: { value: "2027-01-11T14:00" } });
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

    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "google_meet" } });
    fireEvent.change(screen.getByLabelText("Google Meet meeting link"), { target: { value: "https://meet.google.com/abc-defg-hij" } });
    const sent = await offerTwoTimes();
    expect(sent).toMatchObject({ platform: "google_meet", meetingLink: "https://meet.google.com/abc-defg-hij" });
    expect(sent).not.toHaveProperty("createZoomMeeting");
  });
});
