import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

export function brokenDocLinks(files, read = file => readFileSync(resolve(root, file), 'utf8'), exists = path => existsSync(path)) {
  const broken = [];
  for (const file of files) {
    const text = read(file).replace(/```[\s\S]*?```/g, '');
    for (const [, target] of text.matchAll(LINK)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue;
      const path = decodeURIComponent(target.split('#')[0]);
      if (!path) continue;
      if (!exists(resolve(root, dirname(file), path))) broken.push({ file, target });
    }
  }
  return broken;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = execFileSync('git', ['ls-files', '*.md'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const broken = brokenDocLinks(files);
  for (const { file, target } of broken) console.error(`${file}: broken link ${target}`);
  if (broken.length) process.exitCode = 1;
  else console.log(`Doc links resolve in ${files.length} Markdown files.`);
}
