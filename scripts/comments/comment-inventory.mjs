import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
// QUERY_AUDIT_* reasons (db-query-audit.mjs) and the "Query budget:" note check-prism-boundaries requires in query files.
const SKIPPED_FILES = /(^|\/)next-env\.d\.ts$/;
const TOOL_MARKER = /\bQUERY_AUDIT_[A-Z_]+\b|Query budget:|@(type|typedef|satisfies|template|import)\b|@(param|returns?)\s*\{/;
const DIRECTIVE = /^(\/\/|\/\*\*?)\s*(eslint-|@ts-(expect-error|ignore|nocheck|check)|prettier-ignore|istanbul |c8 |v8 |#region|#endregion|@vitest-environment|@jest-environment|biome-ignore|oxlint-|webpackChunkName|@refresh|"use |QUERY_AUDIT_|Query budget:)|^\/\/\/\s*<reference/;

function scriptKind(file) {
  if (/\.tsx$/.test(file)) return ts.ScriptKind.TSX;
  if (/\.jsx$/.test(file)) return ts.ScriptKind.JSX;
  if (/\.(js|mjs|cjs)$/.test(file)) return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function lineIndex(text) {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) if (text.charCodeAt(index) === 10) starts.push(index + 1);
  return position => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= position) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
}

export function collectComments(text, file = 'file.ts') {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, scriptKind(file));
  const ranges = new Map();
  const jsxText = [];
  const jsxBraces = [];
  const add = list => { for (const range of list ?? []) ranges.set(range.pos, range); };
  const visit = node => {
    if (node.kind === ts.SyntaxKind.JsxText) { jsxText.push([node.pos, node.end]); return; }
    if (node.kind === ts.SyntaxKind.JsxExpression && !node.expression) jsxBraces.push([node.getStart(source), node.end]);
    add(ts.getLeadingCommentRanges(text, node.pos));
    add(ts.getTrailingCommentRanges(text, node.end));
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  for (const [pos] of ranges) if (jsxText.some(([start, end]) => pos >= start && pos < end)) ranges.delete(pos);
  const lineOf = lineIndex(text);
  const comments = [];
  for (const range of [...ranges.values()].sort((a, b) => a.pos - b.pos)) {
    const body = text.slice(range.pos, range.end);
    const lineStart = text.lastIndexOf('\n', range.pos - 1) + 1;
    const before = text.slice(lineStart, range.pos).trim();
    const ownLine = before === '' || before === '{';
    const single = range.kind === ts.SyntaxKind.SingleLineCommentTrivia;
    const comment = { start: range.pos, end: range.end, line: lineOf(range.pos), endLine: lineOf(range.end), text: body, ownLine, single,
      directive: DIRECTIVE.test(body.trimStart()) || TOOL_MARKER.test(body),
      jsxBraces: jsxBraces.find(([start, end]) => range.pos > start && range.end < end) ?? null };
    const previous = comments.at(-1);
    if (previous && single && previous.single && ownLine && previous.ownLine && !comment.directive && !previous.directive
      && comment.line === previous.endLine + 1) {
      previous.end = comment.end;
      previous.endLine = comment.endLine;
      previous.text = text.slice(previous.start, comment.end);
    } else comments.push(comment);
  }
  return comments;
}

export const proseComments = (text, file) => collectComments(text, file).filter(comment => !comment.directive);

export function trackedSourceFiles(cwd = root) {
  return execFileSync('git', ['ls-files', '-z'], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0').filter(file => SOURCE.test(file) && !SKIPPED_FILES.test(file));
}

export function commentInventory(cwd = root, files = trackedSourceFiles(cwd)) {
  const result = {};
  for (const file of files) {
    let text;
    try { text = readFileSync(resolve(cwd, file), 'utf8'); } catch { continue; }
    const comments = proseComments(text, file);
    if (!comments.length) continue;
    result[file] = { comments: comments.length, lines: comments.filter(comment => comment.ownLine).reduce((sum, comment) => sum + comment.endLine - comment.line + 1, 0) };
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const inventory = commentInventory();
  const totals = Object.values(inventory).reduce((sum, entry) => ({ comments: sum.comments + entry.comments, lines: sum.lines + entry.lines }), { comments: 0, lines: 0 });
  console.log(JSON.stringify({ files: Object.keys(inventory).length, ...totals }));
}
