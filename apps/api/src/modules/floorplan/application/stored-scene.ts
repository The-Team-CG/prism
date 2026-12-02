import { BadRequestException } from '@nestjs/common';
import type { FloorPlan as PrismaFloorPlan, Prisma } from '@prisma/client';
import { toPrismaJson } from '@prism/kernel/database';
import { floorplanSceneDocumentSchema, type FloorplanSceneDocument } from '@prism/types';
import { tableAssignmentsOf, validateFloorplanScene, zoneSupplierIds } from '@prism/floorplan-scene';

const CLIENT_SEATING_MESSAGE = 'Your event team seats guests on the official layout.';
const CLIENT_ZONE_SUPPLIER_MESSAGE = 'Only your event team can assign suppliers to zones.';

export function assertClientSceneLeavesSeatingToPmcm(scene: FloorplanSceneDocument) {
  if (tableAssignmentsOf(scene).some((table) => table.guestIds.length > 0)) throw new BadRequestException(CLIENT_SEATING_MESSAGE);
  if (zoneSupplierIds(scene).length > 0) throw new BadRequestException(CLIENT_ZONE_SUPPLIER_MESSAGE);
}

export function storedScene(row: Pick<PrismaFloorPlan, 'scene'>): FloorplanSceneDocument {
  if (row.scene === null) throw new Error('Floor plan has no scene');
  return floorplanSceneDocumentSchema.parse(row.scene);
}

export function acceptedScene(scene: FloorplanSceneDocument): FloorplanSceneDocument {
  const validation = validateFloorplanScene(scene);
  if (!validation.ok) throw new BadRequestException({ message: 'Floor plan scene is invalid', issues: validation.issues });
  return validation.scene;
}

export function sceneColumns(scene: FloorplanSceneDocument): { scene: Prisma.InputJsonValue; sceneFormat: string } {
  return { scene: toPrismaJson(scene), sceneFormat: scene.format };
}
