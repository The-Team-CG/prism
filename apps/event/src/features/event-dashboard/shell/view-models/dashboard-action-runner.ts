import { errorText } from "@prism/ui/error-text";
export type DashboardActionRefreshers = {
  refresh: () => Promise<unknown>;
  refreshSelectedEventWorkspace: () => Promise<unknown>;
  loadLiveOps?: () => Promise<unknown>;
};

export function dashboardActionSuccessToast(actionLabel: string): { title: string; description: string } {
  const label = actionLabel.trim();
  return { title: label.charAt(0).toUpperCase() + label.slice(1), description: "Done." };
}

function errorMessage(error: unknown) {
  return errorText(error, "Action failed");
}

export async function refreshAfterDashboardCommand(refreshers: DashboardActionRefreshers): Promise<void> {
  await Promise.all([
    refreshers.refresh(),
    refreshers.refreshSelectedEventWorkspace(),
    refreshers.loadLiveOps?.().catch(() => undefined),
  ]);
}

export async function runDashboardAction(
  actionLabel: string,
  action: () => Promise<unknown>,
  refreshers: DashboardActionRefreshers,
  { reportError, announce }: { reportError: (message: string) => void; announce: (toast: { title: string; description: string }) => void },
): Promise<void> {
  try {
    await action();
  } catch (error) {
    reportError(errorMessage(error));
    return;
  }
  announce(dashboardActionSuccessToast(actionLabel));
  try {
    await refreshAfterDashboardCommand(refreshers);
  } catch (error) {
    reportError(errorMessage(error));
  }
}

export async function runDashboardActionWithSuccess(
  action: () => Promise<unknown>,
  refreshers: DashboardActionRefreshers,
  reportError: (message: string) => void,
): Promise<boolean> {
  try {
    await action();
    await refreshAfterDashboardCommand(refreshers);
    return true;
  } catch (error) {
    reportError(errorMessage(error));
    return false;
  }
}
