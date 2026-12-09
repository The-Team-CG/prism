import { computeSceneBoundsXZ, emitter, useScene, type CameraPose, type SceneBoundsXZ } from "@pascal-app/core";

export const ZOOM_STEP = 1.25;
const DEFAULT_FOV_DEG = 50;
const SAMPLES_PER_SIDE = 8;
const MIN_VISIBLE_SHARE = 0.25;
const CENTRE_MARGIN_M = 1;

type Vec3 = [number, number, number];

export function zoomedPose(pose: CameraPose, factor: number): CameraPose {
  const [px, py, pz] = pose.position;
  const [tx, ty, tz] = pose.target;
  const position: Vec3 = [tx + (px - tx) / factor, ty + (py - ty) / factor, tz + (pz - tz) / factor];
  return { ...pose, position, ...(pose.viewWidth === undefined ? {} : { viewWidth: pose.viewWidth / factor }) };
}

function visibleRadius(pose: CameraPose): number {
  if (pose.viewWidth !== undefined) return pose.viewWidth / 2;
  const distance = Math.hypot(...pose.position.map((value, axis) => value - pose.target[axis]!));
  return distance * Math.tan((((pose.fov ?? DEFAULT_FOV_DEG) / 2) * Math.PI) / 180);
}

export function roomOffScreen(pose: CameraPose, room: SceneBoundsXZ | null): boolean {
  if (!room) return false;
  const [x, z] = [pose.target[0], pose.target[2]];
  const [[minX, minZ], [maxX, maxZ]] = [room.min, room.max];
  const centreInRoom = x >= minX - CENTRE_MARGIN_M && x <= maxX + CENTRE_MARGIN_M && z >= minZ - CENTRE_MARGIN_M && z <= maxZ + CENTRE_MARGIN_M;
  if (centreInRoom) return false;
  const radius = visibleRadius(pose);
  let inView = 0;
  for (let i = 0; i < SAMPLES_PER_SIDE; i++) {
    for (let j = 0; j < SAMPLES_PER_SIDE; j++) {
      const sx = minX + ((i + 0.5) / SAMPLES_PER_SIDE) * (maxX - minX);
      const sz = minZ + ((j + 0.5) / SAMPLES_PER_SIDE) * (maxZ - minZ);
      if (Math.hypot(sx - x, sz - z) <= radius) inView++;
    }
  }
  return inView / SAMPLES_PER_SIDE ** 2 < MIN_VISIBLE_SHARE;
}

export const roomBounds = (): SceneBoundsXZ | null => computeSceneBoundsXZ(useScene.getState().nodes);

export function frameRoom(): void {
  const room = roomBounds();
  emitter.emit("camera-controls:fit-scene", room ? { bounds: room } : {});
}

export const zoomCamera = (pose: CameraPose | null, factor: number) => {
  if (pose) emitter.emit("camera-controls:apply-pose", zoomedPose(pose, factor));
};
export const turnLeft = () => emitter.emit("camera-controls:orbit-ccw", undefined);
export const turnRight = () => emitter.emit("camera-controls:orbit-cw", undefined);
export const toggleViewFromAbove = () => emitter.emit("camera-controls:top-view", undefined);
