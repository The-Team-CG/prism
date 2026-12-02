import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { proseComments, trackedSourceFiles } from './comment-inventory.mjs';

export function listComments(prefixes, read = file => readFileSync(file, 'utf8')) {
  const records = [];
  for (const file of trackedSourceFiles().filter(path => prefixes.some(prefix => path.startsWith(prefix)))) {
    const text = read(file);
    const lines = text.split('\n');
    for (const comment of proseComments(text, file)) {
      const after = lines.slice(comment.endLine).find(line => line.trim()) ?? '';
      records.push({ id: `${file}:${comment.line}`, file, line: comment.line, ownLine: comment.ownLine, text: comment.text,
        code: comment.ownLine ? after.trim() : lines[comment.line - 1].trim() });
    }
  }
  return records;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const prefixes = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
  const records = listComments(prefixes.length ? prefixes : ['']);
  if (process.argv.includes('--json')) console.log(JSON.stringify(records, null, 1));
  else for (const record of records) console.log(`${record.id}\n${record.text}\n    ↳ ${record.code.slice(0, 140)}\n`);
}
