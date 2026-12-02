import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commentInventory } from './comment-inventory.mjs';

const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
export const BASELINE = resolve(root, 'scripts/comments/comment-baseline.json');

export function compareWithBaseline(current, baseline) {
  const grown = [];
  const lowered = [];
  for (const [file, entry] of Object.entries(current)) {
    const allowed = baseline[file] ?? 0;
    if (entry.comments > allowed) grown.push({ file, allowed, actual: entry.comments });
    else if (entry.comments < allowed) lowered.push(file);
  }
  for (const file of Object.keys(baseline)) if (!current[file]) lowered.push(file);
  return { grown, lowered };
}

export function ratchetedBaseline(current, baseline) {
  const next = {};
  for (const [file, allowed] of Object.entries(baseline)) {
    const actual = current[file]?.comments ?? 0;
    if (actual > 0) next[file] = Math.min(actual, allowed);
  }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
}

function readBaseline() {
  return JSON.parse(readFileSync(BASELINE, 'utf8'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const current = commentInventory();
  const total = Object.values(current).reduce((sum, entry) => sum + entry.comments, 0);
  if (process.argv.includes('--init')) {
    const baseline = Object.fromEntries(Object.entries(current).map(([file, entry]) => [file, entry.comments]).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 1)}\n`);
    console.log(`Comment baseline written: ${total} prose comments in ${Object.keys(baseline).length} files.`);
  } else {
    const baseline = readBaseline();
    const { grown, lowered } = compareWithBaseline(current, baseline);
    if (process.argv.includes('--update')) {
      if (grown.length) console.error('The baseline only goes down; remove the new comments first.');
      else {
        writeFileSync(BASELINE, `${JSON.stringify(ratchetedBaseline(current, baseline), null, 1)}\n`);
        console.log(`Comment baseline lowered for ${lowered.length} files; ${total} prose comments remain.`);
      }
    }
    for (const { file, allowed, actual } of grown) {
      console.error(`${file}: ${actual} prose comments, baseline allows ${allowed}. Say it in code (a name, a type, a test) or record the decision in an ADR; see .claude/skills/delete-comment.`);
    }
    if (grown.length) process.exitCode = 1;
    else if (!process.argv.includes('--update')) {
      const slack = lowered.length ? ` ${lowered.length} files are below the baseline; run \`npm run check:comments -- --update\` to bank it.` : '';
      console.log(`Comment ratchet holds: ${total} prose comments.${slack}`);
    }
  }
}
