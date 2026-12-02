import type { ClientDashboardRoute } from "@/features/client-dashboard/workspace/model/client-dashboard-types";

export type ProgressMilestoneKind = "conforme" | "briefing" | "proposal" | "floorplan" | "suppliers" | "payment" | "event";

export type ProgressMilestoneState = "done" | "next" | "late" | "upcoming";

export type ProgressMilestone = {
  kind: ProgressMilestoneKind;
  title: string;
  state: ProgressMilestoneState;
  date: string | null;
  dated: boolean;
  detail?: string;
  route?: ClientDashboardRoute;
};

export type EventProgressSnapshot = {
  lifecycleStage: string;
  lifecycleIndex: number;
  milestones: ProgressMilestone[];
  clientEventDayStatus: string | null;
};
