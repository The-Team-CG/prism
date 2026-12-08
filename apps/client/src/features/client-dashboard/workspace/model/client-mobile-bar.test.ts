import { describe, expect, it } from "vitest";
import { resolveMobileBar } from "@prism/ui";
import { navIconDrift, phoneBarIconClashes } from "@prism/ui/nav-icons";
import type { PrismEvent } from "@prism/types";
import { CLIENT_EVENT_MOBILE_BAR, CLIENT_LIMITED_EVENT_MOBILE_BAR, CLIENT_PORTAL_MOBILE_BAR, clientEventActiveNavItem, clientEventSidebarItems, clientOpenEventSidebarItems, clientPortalSidebarItems } from "./client-dashboard-navigation";

const upcoming = [
  { id: "evt_a", eventName: "Ayala Gala", eventDate: "2099-03-01", status: "planning", archived: false },
  { id: "evt_b", eventName: "Bonifacio Launch", eventDate: "2099-04-01", status: "planning", archived: false },
] as PrismEvent[];

const labels = (items: { label: string; shortLabel?: string }[]) => items.map((item) => item.shortLabel ?? item.label);

describe("client phone bars", () => {
  it("outside an event keeps Home, Events, Calendar and Billing, with requests, files and upcoming events under More", () => {
    const nav = [...clientPortalSidebarItems(2), ...clientOpenEventSidebarItems(upcoming)];
    const bar = resolveMobileBar(CLIENT_PORTAL_MOBILE_BAR, nav);

    expect(labels(bar.tabs)).toEqual(["Home", "Events", "Calendar", "Billing"]);
    expect(bar.header.map((item) => item.id)).toEqual(["messages", "notifications"]);
    expect(bar.more.map((item) => item.label)).toEqual(["Requests", "Files", "Ayala Gala", "Bonifacio Launch"]);
  });

  it("with one event drops the pages that event carries, so no tab or icon points nowhere, and keeps Requests under More", () => {
    const bar = resolveMobileBar(CLIENT_PORTAL_MOBILE_BAR, clientPortalSidebarItems(1));

    expect(labels(bar.tabs)).toEqual(["Home", "Events", "Calendar"]);
    expect(bar.header.map((item) => item.id)).toEqual(["notifications"]);
    expect(bar.more.map((item) => item.label)).toEqual(["Requests"]);
  });

  it("inside an event keeps Overview, Proposal, Payments and Floor plan, with the rest of the workspace under More", () => {
    const bar = resolveMobileBar(CLIENT_EVENT_MOBILE_BAR, clientEventSidebarItems("evt_a", { actualEndedAt: "2099-03-02T00:00:00Z", archived: false }));

    expect(labels(bar.tabs)).toEqual(["Overview", "Proposal", "Payments", "Floor plan"]);
    expect(bar.header.map((item) => item.id)).toEqual(["event-messages"]);
    expect(bar.more.map((item) => item.label)).toEqual(["Guests", "Files", "Feedback"]);
  });
});

describe("client event sidebar", () => {
  const shape = (items: ReturnType<typeof clientEventSidebarItems>) => items.map((item) => [item.label, item.section, Boolean(item.quiet), item.hint ?? null]);

  it("before the conforme shows the briefing, proposal and conforme, with what opens after the conforme drawn quietly", () => {
    const limited = clientEventSidebarItems("evt_a", { actualEndedAt: null, archived: false, clientPortalStatus: "limited" });
    expect(shape(limited)).toEqual([
      ["Overview", "Client Portal", false, null], ["Briefing", "Client Portal", false, null], ["Proposal", "Client Portal", false, null],
      ["Conforme", "Client Portal", false, null], ["Messages", "Client Portal", false, null],
      ["Payments", "After the conforme", true, null], ["Floor plan", "After the conforme", true, null], ["Guests", "After the conforme", true, null],
    ]);
    expect(labels(resolveMobileBar(CLIENT_LIMITED_EVENT_MOBILE_BAR, limited).tabs)).toEqual(["Overview", "Briefing", "Proposal", "Conforme"]);
    expect(phoneBarIconClashes(resolveMobileBar(CLIENT_LIMITED_EVENT_MOBILE_BAR, limited))).toEqual([]);
    expect(clientEventActiveNavItem("conforme", { clientPortalStatus: "limited" })).toBe("event-conforme");
  });

  it("after the conforme folds the briefing into Proposal & conforme and keeps Feedback quiet until the event ends", () => {
    const planning = clientEventSidebarItems("evt_a", { actualEndedAt: null, archived: false, clientPortalStatus: "unlocked", eventDate: "2099-12-11" });
    expect(planning.map((item) => item.label)).toEqual(["Overview", "Proposal & conforme", "Payments", "Floor plan", "Guests", "Files", "Messages", "Feedback"]);
    expect(shape(planning).at(-1)).toEqual(["Feedback", "After the event", true, "Dec 11"]);
    expect(clientEventActiveNavItem("briefing", { clientPortalStatus: "unlocked" })).toBe("event-proposal");
    expect(clientEventActiveNavItem("conforme", { clientPortalStatus: "unlocked" })).toBe("event-proposal");
    expect(clientEventActiveNavItem("briefing", { clientPortalStatus: "limited" })).toBe("event-briefing");

    const ended = clientEventSidebarItems("evt_a", { actualEndedAt: "2099-12-12T00:00:00Z", archived: false, clientPortalStatus: "unlocked" });
    expect(shape(ended).at(-1)).toEqual(["Feedback", "After the event", false, null]);
    expect(clientEventSidebarItems("evt_a", { actualEndedAt: "2099-12-12T00:00:00Z", archived: true }).map((item) => item.label)).toEqual(["Feedback"]);
  });
});

describe("client nav icons", () => {
  it("draws each shared idea with the icon every portal uses, and no two things in one bar alike", () => {
    const portal = [...clientPortalSidebarItems(2), ...clientOpenEventSidebarItems(upcoming)];
    const event = clientEventSidebarItems("evt_a", { actualEndedAt: "2099-03-02T00:00:00Z", archived: false });

    expect(navIconDrift([...portal, ...event])).toEqual([]);
    expect(phoneBarIconClashes(resolveMobileBar(CLIENT_PORTAL_MOBILE_BAR, portal))).toEqual([]);
    expect(phoneBarIconClashes(resolveMobileBar(CLIENT_EVENT_MOBILE_BAR, event))).toEqual([]);
  });
});
