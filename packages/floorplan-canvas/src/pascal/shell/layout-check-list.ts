import { useMemo } from "react";
import type { AnyNode } from "@pascal-app/core";
import { useViewer } from "@pascal-app/viewer";
import { layoutChecks } from "@prism/floorplan-scene";
import type { PrismLayoutIssue } from "@prism/types";
import { useLiveScene } from "./use-live-scene";

export function useLayoutChecks(): PrismLayoutIssue[] {
  const scene = useLiveScene();
  return useMemo(() => layoutChecks(scene), [scene]);
}

export function selectIssue(issue: PrismLayoutIssue) {
  useViewer.getState().setSelection({ selectedIds: issue.pieceIds as AnyNode["id"][] });
}
