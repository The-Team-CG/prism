export const COORDINATOR_HOME_PATH = "/coordinator";

export const COORDINATOR_VIEWS = ["shift", "tasks", "run-sheet", "script", "calendar", "assignments", "registration", "games", "notifications", "messages", "account"] as const;
export type CoordinatorViewId = (typeof COORDINATOR_VIEWS)[number];

export const COORDINATOR_VIEW_LABELS: Record<CoordinatorViewId, string> = {
  shift: "Now",
  tasks: "Tasks & issues",
  "run-sheet": "Run sheet",
  script: "Script",
  calendar: "Calendar",
  assignments: "Assignments",
  registration: "Registration",
  games: "Games",
  notifications: "Notifications",
  messages: "Messages",
  account: "Account",
};

export const OUTSIDE_PORTAL_NOTICE = "outside-portal";

export function coordinatorViewFromParam(value: string | null): CoordinatorViewId {
  return value && (COORDINATOR_VIEWS as readonly string[]).includes(value) ? (value as CoordinatorViewId) : "shift";
}

export function coordinatorViewSearch(view: CoordinatorViewId, eventId?: string | null, notice?: string): string {
  const params = new URLSearchParams({ view });
  if (eventId) params.set("event", eventId);
  if (notice) params.set("notice", notice);
  return `?${params.toString()}`;
}

function isCoordinatorHomePath(pathname: string): boolean {
  return (pathname.replace(/\/+$/, "") || "/") === COORDINATOR_HOME_PATH;
}

export function coordinatorLocationRedirect({ pathname, search }: { pathname: string; search: string }): { search: string } | null {
  if (isCoordinatorHomePath(pathname)) return null;
  return { search: coordinatorViewSearch("shift", new URLSearchParams(search).get("event"), OUTSIDE_PORTAL_NOTICE) };
}
