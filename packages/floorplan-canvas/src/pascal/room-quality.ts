"use client";

import { useEffect } from "react";
import { useScene } from "@pascal-app/core";
import { useViewer } from "@pascal-app/viewer";

export const LARGE_ROOM_TABLE_SEATS = 400;

type SceneNode = { type?: unknown; seats?: unknown; visible?: unknown };

export function tableSeats(nodes: Readonly<Record<string, unknown>>): number {
  return Object.values(nodes as Record<string, SceneNode>).reduce(
    (total, node) => (node.type === "prism-table" && node.visible !== false && typeof node.seats === "number" ? total + node.seats : total),
    0,
  );
}

function lightenAutoQuality() {
  const { renderQualityChoice, renderQuality } = useViewer.getState();
  if (renderQualityChoice === "auto" && renderQuality !== "low") useViewer.setState({ renderQuality: "low" });
}

export function useLargeRoomQuality() {
  const large = useScene((state) => tableSeats(state.nodes) >= LARGE_ROOM_TABLE_SEATS);
  useEffect(() => {
    if (!large) return;
    lightenAutoQuality();
    const stop = useViewer.subscribe(lightenAutoQuality);
    return () => {
      stop();
      const { renderQualityChoice, setRenderQuality } = useViewer.getState();
      if (renderQualityChoice === "auto") setRenderQuality("auto");
    };
  }, [large]);
}
