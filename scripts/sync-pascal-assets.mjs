#!/usr/bin/env node
import { cpSync, existsSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORTALS = new Set(["event", "client"]);
const ENTRIES = ["icons", "cursor.svg", "hdri", "audios", "material"];

const app = process.argv[2];
if (!PORTALS.has(app)) {
  console.error(`Usage: sync-pascal-assets.mjs <${[...PORTALS].join("|")}>`);
  process.exit(1);
}

const source = join(root, "packages", "floorplan-canvas", "assets", "pascal");
const target = join(root, "apps", app, "public");
for (const entry of ENTRIES) {
  rmSync(join(target, entry), { recursive: true, force: true });
  cpSync(join(source, entry), join(target, entry), { recursive: true });
}

const three = resolve(dirname(createRequire(join(root, "packages", "floorplan-canvas", "package.json")).resolve("three")), "..");
const basis = join(three, "examples", "jsm", "libs", "basis");
if (!existsSync(join(basis, "basis_transcoder.wasm"))) throw new Error(`three's Basis transcoder is missing at ${basis}`);
rmSync(join(target, "basis"), { recursive: true, force: true });
cpSync(basis, join(target, "basis"), { recursive: true });

console.log(`[sync-pascal-assets] copied Pascal assets into apps/${app}/public`);
