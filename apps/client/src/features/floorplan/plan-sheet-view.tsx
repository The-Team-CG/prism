"use client";

import { useMemo, type MouseEvent, type ReactNode } from "react";
import { planSheet } from "@prism/floorplan-canvas/sheet";
import type { FloorplanSceneDocument, PrismPlanSheetDetails } from "@prism/types";

export function PlanSheetView({ scene, details, label, className, onPlanClick, testId = "plan-sheet", children }: {
  scene: FloorplanSceneDocument;
  details: PrismPlanSheetDetails;
  label: string;
  className?: string;
  onPlanClick?: (point: { x: number; y: number }) => void;
  testId?: string;
  children?: ReactNode;
}) {
  const sheet = useMemo(() => planSheet(scene, details), [scene, details]);
  const { plan } = sheet;

  function click(event: MouseEvent<SVGSVGElement>) {
    if (!onPlanClick) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const sheetX = ((event.clientX - box.left) / box.width) * sheet.width;
    const sheetY = ((event.clientY - box.top) / box.height) * sheet.height;
    onPlanClick({ x: (sheetX - plan.x) / plan.scale, y: (sheetY - plan.y) / plan.scale });
  }

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${sheet.width} ${sheet.height}`} onClick={click} className={className} data-testid={testId}>
      <g dangerouslySetInnerHTML={{ __html: sheet.body }} />
      {children ? <g transform={`translate(${plan.x} ${plan.y}) scale(${plan.scale})`}>{children}</g> : null}
    </svg>
  );
}
