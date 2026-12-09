import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Material } from "three";
import type { PrismEventPiece, PrismPieceNode, PrismSeatingBlockNode, PrismTableNode } from "@prism/types";
import { accentOf, chairStyleOf } from "../dressing";
import { blockSeatSpots, seatSpots } from "@prism/floorplan-scene";
import { barDesign } from "./bar";
import { danceFloorDesign } from "./dance-floor";
import { clampedValues, type EventDesign } from "./kit";
import { slotMaterial } from "./materials";
import { placeSettingDesign } from "./place-setting";
import { chairDesign, deskDesign, runnerDesign } from "./seating";
import { hasSmallPieceDesign, smallPieceDesign } from "./small-pieces";
import { stageDesign } from "./stage";
import { centrepieceDesign, centrepieceSpots, tableDesign } from "./tables";
import { zoneDesign } from "./zone";

import { designRuntime } from "./runtime";

export { setDesignRuntime, type DesignRuntime } from "./runtime";

export function designFor(piece: Exclude<PrismEventPiece, PrismSeatingBlockNode>): EventDesign {
  switch (piece.type) {
    case "prism-table":
      return tableDesign(piece);
    case "prism-dance-floor":
      return danceFloorDesign(piece);
    case "prism-bar":
      return barDesign(piece);
    case "prism-zone":
      return zoneDesign(piece);
    case "prism-stage":
      return hasSmallPieceDesign(piece.variant) ? smallPieceDesign(piece) : stageDesign(piece);
    default:
      return smallPieceDesign(piece as PrismPieceNode);
  }
}

type Built = Array<{ slot: string; geometry: BufferGeometry }>;

const builds = new Map<string, Built>();

export function buildDesign({ recipe, values }: EventDesign): Built {
  const parameters = clampedValues(recipe, values);
  const key = JSON.stringify([recipe, parameters]);
  const cached = builds.get(key);
  if (cached) return cached;
  const built = designRuntime().build(recipe, parameters);
  for (const { geometry } of built) geometry.userData.shared = true;
  builds.set(key, built);
  return built;
}

function meshes(piece: PrismEventPiece, design: EventDesign, shading: string): Mesh[] {
  return buildDesign(design).map(({ slot, geometry }) => {
    const mesh = new Mesh(geometry, slotMaterial(piece, slot, shading));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  });
}

const UP = new Vector3(0, 1, 0);
const UNIT = new Vector3(1, 1, 1);

type ChairAt = { x: number; z: number; turn: number };

function copiesAt(piece: PrismSeatingBlockNode, design: EventDesign, spots: ChairAt[], shading: string): Mesh[] {
  if (spots.length === 0) return [];
  const at = spots.map(spotMatrix);
  return buildDesign(design).map(({ slot, geometry }) => {
    const instanced = instancedCopies(geometry, slotMaterial(piece, slot, shading), at);
    instanced.castShadow = true;
    return instanced;
  });
}

function seatingBlock(block: PrismSeatingBlockNode, shading: string): Mesh[] {
  const spots = blockSeatSpots(block).map(({ x, z }) => ({ x, z, turn: Math.PI }));
  const extras = [deskDesign(block), runnerDesign(block)].filter((design) => design !== null);
  return [...copiesAt(block, chairDesign(chairStyleOf(block.chairStyle), false), spots, shading), ...extras.flatMap((design) => meshes(block, design, shading))];
}

const spotMatrix = ({ x, z, turn }: ChairAt) => new Matrix4().compose(new Vector3(x, 0, z), new Quaternion().setFromAxisAngle(UP, turn), UNIT);

type Placement = { design: EventDesign; at: Matrix4[]; receivesShadow: boolean };
type Copies = { geometry: BufferGeometry; at: Matrix4[] };
type Draw = { material: Material; receivesShadow: boolean; copies: Copies[] };

function table(node: PrismTableNode, shading: string): Mesh[] {
  const seats = seatSpots(node).map(({ x, z, away: [ax, az] }) => spotMatrix({ x, z, turn: Math.atan2(-ax, -az) }));
  const centrepiece = centrepieceDesign(node);
  const placements: Placement[] = [
    { design: tableDesign(node), at: [new Matrix4()], receivesShadow: true },
    { design: chairDesign(chairStyleOf(node.chairStyle), accentOf(node.sash) !== null), at: seats, receivesShadow: false },
    ...(node.shape === "cocktail" ? [] : [{ design: placeSettingDesign(), at: seats, receivesShadow: false }]),
    ...(centrepiece ? [{ design: centrepiece, at: centrepieceSpots(node).map((spot) => spotMatrix({ ...spot, turn: 0 })), receivesShadow: false }] : []),
  ];
  return drawnByMaterial(node, placements, shading);
}

function drawnByMaterial(node: PrismTableNode, placements: Placement[], shading: string): Mesh[] {
  const draws = new Map<string, Draw>();
  for (const { design, at, receivesShadow } of placements.filter((placement) => placement.at.length > 0)) {
    for (const { slot, geometry } of buildDesign(design)) {
      const material = slotMaterial(node, slot, shading);
      const key = `${shapeKey(node)}|${shading}|${material.uuid}|${receivesShadow}`;
      const draw = draws.get(key) ?? { material, receivesShadow, copies: [] };
      draw.copies.push({ geometry, at });
      draws.set(key, draw);
    }
  }
  return [...draws].map(([key, draw]) => drawnTogether(key, draw));
}

function drawnTogether(key: string, { material, receivesShadow, copies }: Draw): Mesh {
  const [first] = copies;
  const mesh =
    copies.length === 1 && first.at.length > 1
      ? instancedCopies(first.geometry, material, first.at)
      : new Mesh(copies.length === 1 && first.at.length === 1 ? first.geometry : mergedGeometry(key, copies), material);
  mesh.castShadow = true;
  mesh.receiveShadow = receivesShadow;
  return mesh;
}

function instancedCopies(geometry: BufferGeometry, material: Material, at: Matrix4[]): InstancedMesh {
  const instanced = new InstancedMesh(geometry, material, at.length);
  at.forEach((matrix, index) => instanced.setMatrixAt(index, matrix));
  return instanced;
}

const merges = new Map<string, BufferGeometry>();

function mergedGeometry(key: string, copies: Copies[]): BufferGeometry {
  const cached = merges.get(key);
  if (cached) return cached;
  const placed = copies.flatMap(({ geometry, at }) => at.map((matrix) => (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrix)));
  const merged = new BufferGeometry();
  for (const [name, attribute] of Object.entries(placed[0].attributes)) {
    if (!placed.every((geometry) => geometry.getAttribute(name)?.itemSize === attribute.itemSize)) continue;
    merged.setAttribute(name, concatenated(placed.map((geometry) => geometry.getAttribute(name).array), attribute.itemSize));
  }
  for (const geometry of placed) geometry.dispose();
  merged.userData.shared = true;
  merges.set(key, merged);
  return merged;
}

function concatenated(arrays: ArrayLike<number>[], itemSize: number): Float32BufferAttribute {
  const values = new Float32Array(arrays.reduce((total, array) => total + array.length, 0));
  let offset = 0;
  for (const array of arrays) {
    values.set(array, offset);
    offset += array.length;
  }
  return new Float32BufferAttribute(values, itemSize);
}

export function buildEventPiece(piece: PrismEventPiece, shading = "rendered"): Group {
  const group = new Group();
  const parts =
    piece.type === "prism-seating-block" ? seatingBlock(piece, shading) : piece.type === "prism-table" ? table(piece, shading) : meshes(piece, designFor(piece), shading);
  if (parts.length) group.add(...parts);
  return group;
}

export function shapeKey(piece: PrismEventPiece): string {
  const { id: _id, parentId: _parent, position: _position, rotation: _rotation, guestIds: _guests, supplierIds: _suppliers, metadata: _metadata, ...shape } =
    piece as PrismEventPiece & { guestIds?: unknown; metadata?: unknown };
  return JSON.stringify(shape);
}
