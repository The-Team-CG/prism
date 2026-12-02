
import { convertLegacyPlan, matchLegacyGuests } from '@prism/floorplan-scene';
import { canonicalHash } from '../src/modules/floorplan/application/live/canonical-hash.cjs';

export const PASCAL_VERSION = '1.1.6';

const asArray = (value) => (Array.isArray(value) ? value : []);

function byZThenObjectId(a, b) {
  if (a.zIndex !== b.zIndex) return a.zIndex - b.zIndex;
  return a.objectId < b.objectId ? -1 : a.objectId > b.objectId ? 1 : 0;
}

export function legacyObjectsOf(objectRows, objectsJson) {
  return objectRows.length > 0 ? [...objectRows].sort(byZThenObjectId).map((row) => row.objectData) : asArray(objectsJson);
}

function clearSeats(object) {
  return asArray(object.assignedGuestIds).length === 0 ? object : { ...object, assignedGuestIds: [] };
}

function seatCapacity(object) {
  if (object.hidden) return 0;
  return Number.isInteger(object.seats) && object.seats >= 0 ? object.seats : Number.POSITIVE_INFINITY;
}

export function seatOnRoster(objects, guests, roster) {
  const matches = matchLegacyGuests(guests, roster);
  const seated = new Set();
  let dropped = 0;
  const next = objects.map((object) => {
    const assigned = asArray(object.assignedGuestIds);
    if (assigned.length === 0) return object;
    const kept = [];
    for (const legacyGuestId of assigned) {
      const rosterId = matches.get(legacyGuestId);
      if (rosterId === undefined || seated.has(rosterId) || kept.length >= seatCapacity(object)) {
        dropped += 1;
        continue;
      }
      seated.add(rosterId);
      kept.push(rosterId);
    }
    return { ...object, assignedGuestIds: kept };
  });
  return { objects: next, dropped };
}

export const LEGACY_DEFAULT_ROOM_M = { width: 30, height: 20 };
const LARGEST_PLAUSIBLE_ROOM_M = 500;
export function legacyRoomMetres(width, height) {
  const plausible = (value) => Number.isFinite(value) && value > 0 && value <= LARGEST_PLAUSIBLE_ROOM_M;
  return plausible(width) && plausible(height) ? { widthM: width, heightM: height } : { widthM: LEGACY_DEFAULT_ROOM_M.width, heightM: LEGACY_DEFAULT_ROOM_M.height };
}

export function convertPlanScene({ name, width, height, objects, guests, roster }) {
  const seating = roster ? seatOnRoster(objects, guests, roster) : { objects: objects.map(clearSeats), dropped: 0 };
  const scene = convertLegacyPlan({ name, ...legacyRoomMetres(width, height), objects: seating.objects }, PASCAL_VERSION);
  return { scene, dropped: seating.dropped };
}

export function sceneNodeForLegacyId(scene, legacyId) {
  if (!legacyId) return null;
  const node = Object.values(scene.nodes).find((candidate) => candidate.metadata?.legacyId === legacyId);
  return node ? node.id : null;
}

export function convertSnapshot(snapshot, roster) {
  const { scene, dropped } = convertPlanScene({
    name: snapshot.name,
    width: snapshot.width,
    height: snapshot.height,
    objects: asArray(snapshot.objects),
    guests: asArray(snapshot.guests),
    roster,
  });
  return { snapshot: { ...snapshot, scene, sceneFormat: scene.format }, scene, dropped };
}

function emptyReport() {
  return {
    plans: { eventDraft: 0, clientPreference: 0, venueTemplate: 0, other: 0 },
    snapshots: 0,
    draftSnapshots: 0,
    annotationsRemapped: 0,
    annotationObjectsUnmatched: 0,
    decisionsRehashed: 0,
    seatsDroppedByEvent: {},
    skipped: [],
  };
}

export function planFloorplanConversion(data) {
  const report = emptyReport();
  const statements = [];
  const draftsByPlan = new Map(data.drafts.map((draft) => [draft.floorPlanId, draft]));
  const isPreference = (draft) => draft?.sourceType === 'client_preference';
  const seatingRosterFor = (draft) => (draft && !isPreference(draft) ? data.roster.get(draft.eventId) ?? [] : null);

  const skip = (row, reason) => report.skipped.push({ ...row, reason: reason instanceof Error ? reason.message.split('\n')[0] : String(reason) });

  for (const plan of data.plans) {
    if (plan.scene) continue;
    const draft = draftsByPlan.get(plan.id);
    const kind = draft ? (isPreference(draft) ? 'clientPreference' : 'eventDraft') : data.templatePlanIds.has(plan.id) ? 'venueTemplate' : 'other';
    const roster = seatingRosterFor(draft);
    let converted;
    try {
      converted = convertPlanScene({
        name: plan.name,
        width: plan.width,
        height: plan.height,
        objects: legacyObjectsOf(plan.objectRows, plan.objects),
        guests: asArray(plan.guests),
        roster,
      });
    } catch (error) {
      skip({ table: 'floor_plans', id: plan.id }, error);
      continue;
    }
    const { scene, dropped } = converted;
    report.plans[kind] += 1;
    if (draft && roster) report.seatsDroppedByEvent[draft.eventId] = (report.seatsDroppedByEvent[draft.eventId] ?? 0) + dropped;
    statements.push({
      unitId: plan.id,
      text: 'update floorplan.floor_plans set scene = $1, scene_format = $2 where id = $3 and scene is null',
      values: [scene, scene.format, plan.id],
    });
  }

  for (const draft of data.drafts) {
    const roster = seatingRosterFor(draft);
    const rehashed = new Map();
    const draftStatements = [];
    try {
      for (const column of ['submittedSnapshot', 'approvedSnapshot']) {
        const stored = draft[column];
        if (!stored || stored.scene) continue;
        const oldHash = canonicalHash(stored);
        const converted = convertSnapshot(stored, roster);
        rehashed.set(oldHash, converted);
        draftStatements.push({
          unitId: draft.floorPlanId,
          text: `update floorplan.floor_plan_drafts set ${column === 'submittedSnapshot' ? 'submitted_snapshot' : 'approved_snapshot'} = $1 where id = $2`,
          values: [converted.snapshot, draft.id],
        });
      }
    } catch (error) {
      skip({ table: 'floor_plan_drafts', id: draft.id, planId: draft.floorPlanId }, error);
      continue;
    }
    report.draftSnapshots += draftStatements.length;
    statements.push(...draftStatements);
    if (rehashed.size === 0) continue;
    planSnapshotRehash(data, draft, rehashed, statements, report);
  }

  for (const version of data.versions) {
    if (version.snapshot?.scene) continue;
    const draft = data.drafts.find((candidate) => candidate.id === version.draftId);
    if (!draft) continue;
    let converted;
    try {
      converted = convertSnapshot(version.snapshot, seatingRosterFor(draft));
    } catch (error) {
      skip({ table: 'floor_plan_snapshot_versions', id: version.id, planId: draft.floorPlanId }, error);
      continue;
    }
    report.snapshots += 1;
    statements.push({
      unitId: draft.floorPlanId,
      text: 'update floorplan.floor_plan_snapshot_versions set snapshot = $1 where id = $2',
      values: [converted.snapshot, version.id],
    });
  }

  return { statements, report };
}

function planSnapshotRehash(data, draft, rehashed, statements, report) {
  for (const annotation of data.annotations.filter((row) => row.draftId === draft.id)) {
    const converted = rehashed.get(annotation.snapshotHash);
    if (!converted) continue;
    const objectId = annotation.objectId ? sceneNodeForLegacyId(converted.scene, annotation.objectId) : null;
    if (annotation.objectId && objectId === null) report.annotationObjectsUnmatched += 1;
    report.annotationsRemapped += 1;
    statements.push({
      unitId: draft.floorPlanId,
      text: 'update floorplan.client_annotations set snapshot_hash = $1, object_id = $2 where id = $3',
      values: [canonicalHash(converted.snapshot), objectId, annotation.id],
    });
  }
  for (const decision of data.decisions.filter((row) => row.draftId === draft.id)) {
    const converted = rehashed.get(decision.snapshotHash);
    if (!converted) continue;
    const snapshotHash = canonicalHash(converted.snapshot);
    const payloadHash = canonicalHash({ eventId: decision.eventId, draftId: decision.draftId, snapshotHash, action: decision.action, comment: decision.comment });
    report.decisionsRehashed += 1;
    statements.push({
      unitId: draft.floorPlanId,
      text: 'update floorplan.client_decisions set snapshot_hash = $1, payload_hash = $2 where id = $3',
      values: [snapshotHash, payloadHash, decision.id],
    });
  }
}

export async function applyFloorplanConversion(client, statements) {
  const units = new Map();
  for (const statement of statements) units.set(statement.unitId, [...(units.get(statement.unitId) ?? []), statement]);
  let committed = 0;
  for (const unitStatements of units.values()) {
    await client.query('begin');
    try {
      for (const statement of unitStatements) await client.query(statement.text, statement.values);
      await client.query('commit');
      committed += 1;
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    }
  }
  return committed;
}

export function formatReport(report, { dryRun }) {
  const lines = [
    `Plans converted: ${JSON.stringify(report.plans)}`,
    `Snapshot versions converted: ${report.snapshots}`,
    `Draft snapshot columns converted: ${report.draftSnapshots}`,
    `Annotations remapped: ${report.annotationsRemapped} (object ids with no scene node: ${report.annotationObjectsUnmatched})`,
    `Decisions rehashed: ${report.decisionsRehashed}`,
    `Seats dropped per event: ${JSON.stringify(report.seatsDroppedByEvent)}`,
  ];
  if (report.skipped.length > 0) {
    lines.push(`Skipped ${report.skipped.length} row(s) that could not be read; fix each and run the conversion again before migration 20261127090000:`);
    for (const row of report.skipped) lines.push(`  ${row.table} ${row.id}${row.planId ? ` (plan ${row.planId})` : ''}: ${row.reason}`);
  }
  if (dryRun) lines.push('Dry run: nothing was written.');
  return lines.join('\n');
}
