import { describe, expect, it } from "vitest";
import { COORDINATOR_VIEW_LABELS, coordinatorLocationRedirect, coordinatorViewFromParam } from "./coordinator-portal-routes";

describe("coordinator portal routes", () => {
  it("opens the Games view from ?view=games and keeps it in place", () => {
    expect(coordinatorViewFromParam("games")).toBe("games");
    expect(COORDINATOR_VIEW_LABELS.games).toBe("Games");
    expect(coordinatorLocationRedirect({ pathname: "/coordinator", search: "?view=games&event=evt_1" })).toBeNull();
  });

  it("brings a coordinator on a PMCM path home to their shift, keeping the event and saying why", () => {
    expect(coordinatorLocationRedirect({ pathname: "/dashboard/finance", search: "?event=evt_1" })).toEqual({ search: "?view=shift&event=evt_1&notice=outside-portal" });
    expect(coordinatorLocationRedirect({ pathname: "/dashboard", search: "?view=tasks" })).toEqual({ search: "?view=shift&notice=outside-portal" });
  });
});
