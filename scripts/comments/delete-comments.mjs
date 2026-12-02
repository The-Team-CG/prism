import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { proseComments } from './comment-inventory.mjs';

export function deleteComments(text, file, lines) {
  const wanted = new Set(lines);
  const targets = proseComments(text, file).filter(comment => wanted.has(comment.line)).sort((a, b) => b.start - a.start);
  let next = text;
  for (const comment of targets) {
    let start = comment.start;
    let end = comment.end;
    if (comment.jsxBraces) [start, end] = comment.jsxBraces;
    const lineStart = next.lastIndexOf('\n', start - 1) + 1;
    const lineEndIndex = next.indexOf('\n', end);
    const lineEnd = lineEndIndex === -1 ? next.length : lineEndIndex;
    const ownLine = next.slice(lineStart, start).trim() === '' && next.slice(end, lineEnd).trim() === '';
    if (ownLine) next = next.slice(0, lineStart) + next.slice(lineEndIndex === -1 ? lineEnd : lineEnd + 1);
    else {
      const trimmedStart = next.slice(0, start).replace(/[ \t]+$/, '').length;
      next = next.slice(0, trimmedStart) + next.slice(end);
    }
  }
  return { text: next, removed: targets.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const from = process.argv.indexOf('--from');
  const ids = from === -1 ? process.argv.slice(2) : readFileSync(process.argv[from + 1], 'utf8').split(/\r?\n/).filter(Boolean);
  const byFile = new Map();
  for (const arg of ids) {
    const at = arg.lastIndexOf(':');
    const file = arg.slice(0, at);
    byFile.set(file, [...(byFile.get(file) ?? []), Number(arg.slice(at + 1))]);
  }
  let total = 0;
  for (const [file, lines] of byFile) {
    const { text, removed } = deleteComments(readFileSync(file, 'utf8'), file, lines);
    if (removed !== lines.length) console.error(`${file}: asked for ${lines.length} comments, found ${removed}; check the line numbers.`);
    writeFileSync(file, text);
    total += removed;
  }
  console.log(`Removed ${total} comments in ${byFile.size} files.`);
}
