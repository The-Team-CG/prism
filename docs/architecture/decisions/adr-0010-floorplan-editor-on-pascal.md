---
type: "Decision"
title: "Floor plan editor on Pascal"
status: canonical
decision_date: "2026-11-19"
---
# ADR-0010: Floor plan editor on Pascal

## Summary

- **Decision:** PMCM's floor plan editor is the Pascal editor (`pascalorg/editor`, MIT), used through its npm
  packages inside `@prism/floorplan-canvas`. PRISM's event pieces are a Pascal plugin, and scenes save through the
  PRISM API.
- **Pinned:** `@pascal-app/*` 1.1.6, exact, with no range. Upgrades are deliberate changes that re-run the checks below.
- **Storage:** a plan's scene is Pascal's scene graph stored on `floorplan.floor_plans.scene` as format `pascal-v1`.
  The browser is never the source of truth.

## Context

PMCM needs layouts that start from a real room and that clients can understand. Pascal provides an editing engine with
a 2D plan and a 3D view of one scene, direct manipulation, undo, guide images, plugins for new kinds of object and agent
tools.

## Decision

The four approaches considered were: depend on Pascal's packages (chosen), copy its source (rejected: we would
maintain a fast-moving codebase), a home-grown 2D canvas with only Pascal's viewer for clients (rejected: editing
stays flat), and host Pascal's container in an iframe (ruled out: separate login and storage outside PRISM roles).

### Packages

- **`@prism/types`** holds the scene document and the `prism-*` event piece schemas, like every shared contract.
- **`@prism/floorplan-scene`** is pure TypeScript with no UI. It validates a scene (size limits, dangling parents, piece
  schemas), lists table seating and builds blank-room scenes. The API and the editor both use it.
- **`@prism/floorplan-canvas`** hosts Pascal. `./editor` is `PrismFloorplanEditor` and `./plugin` is the
  `prism:event-layout` plugin (`apiVersion: 1`). It still makes no HTTP, session or role decision.

### Plugin contract

Each event piece type is a node definition whose `kind` is its scene `type` and whose `schema` is the Task 1 Zod schema
from `@prism/types`, so the editor and the API agree on one shape. Guests and suppliers appear in a
scene as IDs only.

### Browser state

The editor always gets `onLoad` and `onSave`, so Pascal never writes a scene to local storage or IndexedDB. Pascal
keeps UI preferences in localStorage; they hold no layout data. Pascal's `saveAsset` writes guide images to IndexedDB,
so tracing images must go through PRISM storage before guide images are offered.

### Saving

Every scene save is validated by `@prism/floorplan-scene`. It must name the plan version it was based on, and a stale
version is refused with 409. Table seating rules apply to scene tables. The event app sends autosaves one at a
time, each against the version the previous save returned. A read-only session holds Pascal's read-only lease and
never saves.

## Consequences

- **Upgrades:** raising the Pascal version means rerunning the spike checks (build, theme, no browser source of truth,
  WebGL fallback, bundle size), refreshing the copied icons, HDRI and sounds in `apps/event/public` from the new
  release's commit, and reviewing `patches/@pascal-app+editor+1.1.6.patch`.
- **Typecheck reach:** the editor ships TypeScript source, so our typecheck covers it. `@types/pdfkit`,
  `@types/blob-stream` and a one-line patch keep it clean under PRISM's settings.
- **Bundle:** the editor adds about 2.8 MB of compressed JavaScript, loaded only when a draft opens in it.

- **Snapshots:** every submitted and approved snapshot carries the scene. A plan without a readable scene is corrupt
  data and fails loudly (`stored-scene.ts`).
- **Chrome patch:** Pascal gives no switch for its plugin manager, level chip, sky control, compass, shortcuts card,
  scans control or the read-only action bars. The editor patch hides them only when the host sets
  `globalThis.__PRISM_HOST__`, which `@prism/floorplan-canvas/editor` does on import; `pascal-chrome.test.ts` fails
  if the patch is not applied. Everything else is a supported extension point: `<Editor>` slots, node fields
  (`floorplan`, `geometry`, `parametrics`, `quickActions`, `movable.override` for locks) and exported stores.
- **Host-owned placement and lenses:** Pascal mounts a kind's `tool` inside the 3D canvas, which a plan opened in 2D
  never mounts, so Library placement listens to Pascal's grid events in the host and the 3D tool only draws the ghost.
  Pascal caches each piece's 2D drawing by node, so the Seating and Supplier zones lenses draw as an overlay in
  `floorplanSceneSlot` instead of inside `floorplan()`.
- **Seating source:** the editor seats the event's guest roster (`operations`), not the plan's own guest list. A scene
  save is checked against the roster through the `read-models/floorplan-seating` reader, and a zone may name only
  suppliers with a selected quote on the event.

## Product and modelling decisions

- **Clients read scenes without the editor.** `planDrawing(scene)` in `@prism/floorplan-scene` gives the room outline,
  visible walls and pieces; the client's official layout, review canvas and preview draw it as SVG, so viewing never
  downloads the editor.
- **Clients draw preferences in Pascal.** A client's own preference draft opens in `@prism/floorplan-canvas/editor` with
  no guests and no suppliers; the API accepts a client scene save only on their own preference draft.
- **Review pins are normalized:** `anchorX`/`anchorY` are 0–1 across the room box and `objectId` names a scene node.
- **Venue templates are scenes.** "Save as venue template" stores the current scene; a draft from a template copies it
  with fresh node IDs and no seated guests.
- **Guests come from the event roster** (`operations`, with RSVP and dietary), seated by roster ID; seat numbers are list
  order. Hiding a table with seated guests is blocked. Seating blocks count toward capacity, but guests sit only at
  tables. Where table seating is not allowed (public events or 200+ guests), the Guests tab explains why and the
  seating tools are hidden.
- **Zones name only suppliers booked on the event;** the API refuses any other.
- **Our nodes stay ours.** `prism-*` node types and their data do not change; each kind builds its 3D from a Pascal
  design (`Recipe`) with PRISM materials, and its 2D symbol is ours, styled like Pascal's plan.
- **No Pascal catalog models** (hosted with no stated licence) and no Pascal-hosted AI. AI runs through the PRISM gateway
  without personal data.
- **Checks warn;** approval needs an acknowledgement. Thresholds default per check and are configurable per room.
- **Layout rules** (`LAYOUT_RULES` in `layout-checks.ts`): seated tables keep 1.5 m between edges so chairs push back
  and staff pass; a seating aisle is 1.2 m; a row needs an aisle within 14 seats. Gaps within a centimetre pass, because
  footprints are drawn to the centimetre.
- **Setup styles** (`room-planning.ts`) seat banquet rounds of ten 1.5 m apart, one block of theater or classroom rows
  facing the stage, or a cocktail table per eight guests, nearest the stage first; nothing already placed moves.
- **Venue features are locked:** a draft from a venue survey cannot move or delete its walls, stage, exits or pillars.
- **A client draws layout only.** Every way a client stores a scene drops seating and supplier zones, and a client
  preference cannot hide an official plan awaiting review or approved. Only the primary contact's annotations count as
  the client's response.
- **A template is the venue's layout:** a draft from it copies geometry and scene, never the source event's guests or
  suppliers; the event's own roster and bookings fill it. A template's room size is measured from its walls.
- **Seating rules apply to new seats only:** a layout save must keep every assignment eligible and may add seats only
  where the event allows seating (not public or large events); seats made before a rule applied stay.
- **PRISM serves Pascal's textures, sounds, icons and KTX2 decoder from the portal's own origin**
  (`pascal-runtime.ts`, `apps/event/public/PASCAL-ASSETS.md`), never from Pascal's hosted site. A dyed finish drops the
  library material's baked colour and ambient occlusion, which read as blotches once recoloured.
- **Builds are cached per design and values and marked shared,** so thirty identical tables build once and Pascal never
  disposes a geometry another piece uses. Chairs and place settings are instanced, because a Pascal design builds at most
  512 shapes; a size parameter ranges from half to twice the piece's size because Pascal checks a design across its
  whole range.
- **The editor enters building mode before Pascal restores a scene;** a 2D layout in site mode leaves no active level.
  Below desk width the plan opens view-only, and edits made before it narrowed still save.
- **A seated table cannot be hidden, a copied piece starts with nobody seated, and unseating stays open when seating
  closes,** so a refused seat can always be cleared. Printed pages escape every name, because guests' names are typed by
  people.
- **Saved plan objects keep the editor's shape and unknown fields,** so a save never strips editor data and seat
  assignments can still be checked on the server.
- **A client's review is pinned to the snapshot they saw** by a canonical content hash (`canonical-hash.cjs`).
- **Writes lock the Lifecycle event first and the Floorplan draft second,** so approval, reopening and resubmission
  follow one order. The event row lock serializes version reservations; gaps from rolled-back reservations are harmless.

## Verification

```bash
npm --workspace @prism/floorplan-scene run test
npm --workspace @prism/floorplan-canvas run test && npm --workspace @prism/floorplan-canvas run typecheck
npm --workspace prism-api run test -- plans.service floor-plan-workflow
npm --workspace @prism/event run test && npm --workspace @prism/event run typecheck
npm run check:boundaries && npm run check:migrations
```
