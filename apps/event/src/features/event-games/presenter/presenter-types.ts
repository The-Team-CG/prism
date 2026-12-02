import type { ReactElement } from "react";
import type { PrismGameHostState } from "@prism/types";

export interface PresenterRendererProps {
  state: PrismGameHostState;
  pictureUrl?: string | null;
}

export type PresenterRenderer = (props: PresenterRendererProps) => ReactElement | null;

export function answersClosedForRoom(state: PrismGameHostState): boolean {
  return state.status === "paused" || (state.status === "live" && state.currentRound?.resultsOpen === true);
}
