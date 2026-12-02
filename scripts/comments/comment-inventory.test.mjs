import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectComments, proseComments } from './comment-inventory.mjs';
import { compareWithBaseline, ratchetedBaseline } from './check-comments.mjs';
import { deleteComments } from './delete-comments.mjs';

test('only real comments count: text in strings, templates, regexes and JSX is code, and tool directives are not prose', () => {
  const source = [
    'const url = "http://example.test/*not a comment*/";',
    'const template = `// still a string ${value /* inside */}`;',
    'const pattern = /\\/\\/ not a comment/g;',
    '// eslint-disable-next-line no-console',
    '/** Names the thing. */',
    'export function thing() {',
    '  // first line',
    '  // second line of the same note',
    '  return <div>// jsx text {/* jsx note */}</div>; // trailing',
    '}',
  ].join('\n');
  const prose = proseComments(source, 'example.tsx').map(comment => comment.text);
  assert.deepEqual(prose, ['/* inside */', '/** Names the thing. */', '// first line\n  // second line of the same note', '/* jsx note */', '// trailing']);
  assert.equal(collectComments(source, 'example.tsx').filter(comment => comment.directive).length, 1);
});

test('own-line comments shed whole lines; a trailing comment sheds none', () => {
  const [block, trailing] = proseComments('/**\n * Two lines.\n */\nconst a = 1; // why\n', 'a.ts');
  assert.deepEqual([block.ownLine, block.endLine - block.line + 1], [true, 3]);
  assert.equal(trailing.ownLine, false);
});

test('the ratchet lets files lose comments, never gain them, and banks reductions without raising any count', () => {
  const baseline = { 'a.ts': 3, 'b.ts': 2, 'gone.ts': 1 };
  const current = { 'a.ts': { comments: 1 }, 'b.ts': { comments: 3 }, 'new.ts': { comments: 1 } };
  const { grown, lowered } = compareWithBaseline(current, baseline);
  assert.deepEqual(grown, [{ file: 'b.ts', allowed: 2, actual: 3 }, { file: 'new.ts', allowed: 0, actual: 1 }]);
  assert.deepEqual(lowered.sort(), ['a.ts', 'gone.ts']);
  assert.deepEqual(ratchetedBaseline(current, baseline), { 'a.ts': 1, 'b.ts': 2 });
});

test('deleting comments removes their lines, trailing text and JSX braces, and leaves the code compiling to the same shape', () => {
  const source = [
    'import { a } from "a";',
    '',
    '/**',
    ' * Says what a does.',
    ' */',
    'export function view() {',
    '  const keep = "// not a comment";',
    '  // explains the next line',
    '  const b = a(); // trailing note',
    '  return (',
    '    <div>',
    '      {/* JSX note */}',
    '      <span>{b}</span>',
    '    </div>',
    '  );',
    '}',
  ].join('\n');
  const lines = proseComments(source, 'view.tsx').map(comment => comment.line);
  const { text, removed } = deleteComments(source, 'view.tsx', lines);
  assert.equal(removed, 4);
  assert.equal(text, [
    'import { a } from "a";',
    '',
    'export function view() {',
    '  const keep = "// not a comment";',
    '  const b = a();',
    '  return (',
    '    <div>',
    '      <span>{b}</span>',
    '    </div>',
    '  );',
    '}',
  ].join('\n'));
  assert.deepEqual(proseComments(text, 'view.tsx'), []);
});

test('markers that checks read are directives, wherever they sit in the comment', () => {
  const source = [
    '// Transaction scope: DB only. QUERY_AUDIT_RAW_SQL: serialize the confirmation.',
    'await tx.$queryRaw`select 1`;',
    '/** Query budget: one read per event. */',
    'export const read = 1;',
    '// plain prose',
  ].join('\n');
  assert.deepEqual(proseComments(source, 'queries.ts').map(comment => comment.text), ['// plain prose']);
  assert.equal(deleteComments(source, 'queries.ts', [1, 3]).removed, 0, 'Deletion never touches a directive.');
});

test('a comment alone in a block keeps the block; only a JSX expression container goes with its comment', () => {
  const source = [
    'try { run(); } catch {',
    '  // retry is not worth it',
    '}',
    'try { run(); } catch { /* ignored */ }',
    'const view = <div>{/* note */}</div>;',
  ].join('\n');
  const { text } = deleteComments(source, 'blocks.tsx', [2, 4, 5]);
  assert.equal(text, ['try { run(); } catch {', '}', 'try { run(); } catch { }', 'const view = <div></div>;'].join('\n'));
});
