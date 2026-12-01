import { PASCAL_VERSION, convertLegacyPlan } from '@prism/floorplan-scene';
import canonicalHashModule from '../../modules/floorplan/application/live/canonical-hash.cjs';

/**
 * Floor plans for the showcase, built the way the app builds them: a room of walls and a floor plate, with the event's
 * pieces converted from the plan editor's object format into a Pascal scene. Rooms are in metres.
 *
 * The official layout is a banquet hall: an LED wall and stage at the top, round tables of 10 filling the floor toward
 * the stage, a buffet line along the right wall, and registration, a photo wall and the exits along the bottom.
 */

const { canonicalHash } = canonicalHashModule;
const TABLE = 1.8;
/** Centre-to-centre table spacing: 1.5 m between table edges plus chairs on both sides, with room to walk. */
const PITCH = 3.6;
const STAGE = { w: 8, h: 3 };
/** Space above the tables for the stage and a front aisle, and below them for the buffet, registration and exits. */
const FRONT_M = 7;
const BACK_M = 7;
const SIDE_M = 2.5;
const BUFFET_M = 3;

/** A plan-editor object with the asset library's defaults; ids number the pieces of one layout. */
function pieceFactory() {
  let sequence = 0;
  return (fields) => {
    sequence += 1;
    return { id: `${fields.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}_${sequence}`, rotation: 0, fill: '#FFF4EC', stroke: '#9060A0', strokeWidth: 0.04, locked: false, hidden: false, ...fields };
  };
}

/** Columns and rows of tables for a guest count: a little wider than deep, as a ballroom faces its stage. */
function tableGrid(guests) {
  const tables = Math.max(4, Math.ceil(guests / 10));
  const columns = Math.max(3, Math.ceil(Math.sqrt(tables * 1.6)));
  return { tables, columns, rows: Math.ceil(tables / columns) };
}

/** The room a guest count needs, in whole metres. */
function roomFor(guests) {
  const { columns, rows } = tableGrid(guests);
  return { width: Math.ceil(2 * SIDE_M + columns * PITCH + BUFFET_M), height: Math.ceil(FRONT_M + rows * PITCH + BACK_M) };
}

/** Staging and front-of-house pieces every layout has; suppliers are named only on PMCM's official plan. */
function fixedPieces(piece, width, height, suppliers = {}) {
  const centre = (width - BUFFET_M) / 2;
  const assigned = (id) => (id ? { assignedSupplierIds: [id] } : {});
  return [
    piece({ name: 'LED Wall', kind: 'rect', category: 'stage', x: centre - 3, y: 0.6, w: 6, h: 0.4, label: 'LED wall', ...assigned(suppliers.stage) }),
    piece({ name: 'Stage', kind: 'rect', category: 'stage', x: centre - STAGE.w / 2, y: 1.2, w: STAGE.w, h: STAGE.h, label: 'Main stage', ...assigned(suppliers.stage) }),
    piece({ name: 'Registration Desk', kind: 'rect', category: 'registration', x: centre - 3, y: height - 2.2, w: 2.4, h: 0.8, label: 'Registration', ...assigned(suppliers.registration) }),
    piece({ name: 'Registration Desk', kind: 'rect', category: 'registration', x: centre + 0.6, y: height - 2.2, w: 2.4, h: 0.8, label: 'Registration', ...assigned(suppliers.registration) }),
    piece({ name: 'Photo Wall', kind: 'rect', category: 'registration', x: 1.2, y: height - 1.2, w: 3, h: 0.3, label: 'Photo wall' }),
    piece({ name: 'Fire Extinguisher', kind: 'ellipse', category: 'safety', x: 0.5, y: 0.5, w: 0.3, h: 0.3 }),
    piece({ name: 'Fire Extinguisher', kind: 'ellipse', category: 'safety', x: width - 0.8, y: height - 0.8, w: 0.3, h: 0.3 }),
  ];
}

/**
 * PMCM's official layout for an event. `seating` lists the roster guests at each numbered table; tables beyond it
 * are set but unassigned. Returns the scene and the room size the plan row stores.
 */
export function officialLayout({ name, guests, suppliers, seating = [] }) {
  const { width, height } = roomFor(guests);
  const { tables, columns } = tableGrid(guests);
  const floorWidth = width - BUFFET_M;
  const firstX = (floorWidth - (columns - 1) * PITCH) / 2;
  const piece = pieceFactory();
  const objects = fixedPieces(piece, width, height, suppliers);
  for (let index = 0; index < tables; index += 1) {
    const number = index + 1;
    const x = firstX + (index % columns) * PITCH;
    const y = FRONT_M + PITCH / 2 + Math.floor(index / columns) * PITCH;
    const guestIds = seating.find((table) => table.number === number)?.guestIds ?? [];
    objects.push(piece({ name: 'Round Banquet (10pax)', kind: 'ellipse', category: 'furniture', x: x - TABLE / 2, y: y - TABLE / 2, w: TABLE, h: TABLE, seats: 10, label: `T${number}`, ...(guestIds.length ? { assignedGuestIds: guestIds } : {}) }));
  }
  objects.push(piece({ name: 'Buffet Table', kind: 'rect', category: 'furniture', x: width - BUFFET_M + 0.6, y: FRONT_M, w: 0.8, h: Math.min(9, height - FRONT_M - BACK_M + 2), label: 'Buffet', ...(suppliers?.catering ? { assignedSupplierIds: [suppliers.catering] } : {}) }));
  return { scene: convertLegacyPlan({ name, widthM: width, heightM: height, objects }, PASCAL_VERSION), width, height };
}

/** The client's layout idea: the room with the stage and registration where they want them; seating is PMCM's to plan. */
export function preferenceLayout({ name, guests }) {
  const { width, height } = roomFor(guests);
  return { scene: convertLegacyPlan({ name, widthM: width, heightM: height, objects: fixedPieces(pieceFactory(), width, height) }, PASCAL_VERSION), width, height };
}

/** A plan's snapshot as the workflow service stores it on submit and approval. */
export function planSnapshot({ id, name, venue, width, height, pax, scene, updatedAt }) {
  return { id, name, venue, width, height, gridSize: 1, pax, scene, sceneFormat: scene.format, updatedAt };
}

/** The hash a client review pins a decision to, as the review service computes it. */
export const snapshotHash = (snapshot) => canonicalHash(snapshot);
