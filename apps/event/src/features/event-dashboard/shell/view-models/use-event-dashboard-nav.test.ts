import { describe, expect, it } from "vitest";
import { resolveMobileBar } from "@prism/ui";
import { navIconDrift, phoneBarIconClashes } from "@prism/ui/nav-icons";
import { eventPortalNavItems, pmcmMobileBar } from "./use-event-dashboard-nav";

const labels = (items: { label: string; shortLabel?: string }[]) => items.map((item) => item.shortLabel ?? item.label);

describe("PMCM phone bar", () => {
  it("on the desk keeps Inbox, Events, Inquiries and Calendar, with notifications on top and the rest under More", () => {
    const bar = resolveMobileBar(pmcmMobileBar(false), eventPortalNavItems({ inEventWorkspace: false }));

    expect(labels(bar.tabs)).toEqual(["Inbox", "Events", "Inquiries", "Calendar"]);
    expect(bar.header.map((item) => item.id)).toEqual(["notifications"]);
    expect(bar.more.map((item) => item.label)).toEqual(["Clients", "Suppliers", "Team", "Finance", "Audit", "Privacy", "Settings"]);
  });

  it("inside an event keeps Overview, Planning, Suppliers and Live, with the way back to all events under More", () => {
    const bar = resolveMobileBar(pmcmMobileBar(true), eventPortalNavItems({ inEventWorkspace: true }));

    expect(labels(bar.tabs)).toEqual(["Overview", "Planning", "Suppliers", "Live"]);
    expect(bar.header.map((item) => item.id)).toEqual(["event-messages"]);
    expect(bar.more.map((item) => item.label)).toEqual(["Team & roles", "Floorplans", "Billing", "Registration & games", "Files", "Rules & compliance", "Post-event", "All events", "Inbox"]);
  });
});

describe("PMCM event sidebar by lifecycle stage", () => {
  const groups = (stage: Parameters<typeof eventPortalNavItems>[0]["eventStage"]) => {
    const nav = eventPortalNavItems({ inEventWorkspace: true, eventStage: stage, eventDate: "2026-12-11" });
    return Object.fromEntries(["This stage", "Opens later", "Done"].map((section) => [section, nav.filter((item) => item.section === section).map((item) => [item.label, item.hint ?? (item.complete ? "done" : "")])]));
  };

  it("works the proposal first and keeps later tabs reachable but quiet, with when they open", () => {
    const nav = groups("briefing_proposal");
    expect(nav["This stage"].map(([label]) => label)).toEqual(["Overview", "Planning & decisions", "Suppliers"]);
    expect(nav["Opens later"]).toContainEqual(["Live operations", "Dec 11"]);
    const live = eventPortalNavItems({ inEventWorkspace: true, eventStage: "briefing_proposal", eventDate: "2026-12-11" }).find((item) => item.label === "Live operations");
    expect(live).toMatchObject({ quiet: true });
  });

  it("after the event leads with close-out and marks the finished stages done", () => {
    const nav = groups("closure_archive");
    expect(nav["This stage"].map(([label]) => label)).toEqual(["Overview", "Post-event", "Rules & compliance", "Billing", "Files"]);
    expect(nav.Done).toContainEqual(["Live operations", "done"]);
    expect(nav["Opens later"]).toEqual([]);
  });
});

describe("PMCM nav icons", () => {
  it("draws each shared idea with the icon every portal uses, and no two things in one bar alike", () => {
    for (const inEventWorkspace of [false, true]) {
      const nav = eventPortalNavItems({ inEventWorkspace });

      expect(navIconDrift(nav)).toEqual([]);
      expect(phoneBarIconClashes(resolveMobileBar(pmcmMobileBar(inEventWorkspace), nav))).toEqual([]);
    }
  });
});
