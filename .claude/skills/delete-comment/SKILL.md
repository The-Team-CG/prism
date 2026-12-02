---
name: delete-comment
description: Sweep code comments in part of the repo. Classify each prose comment as tautology, stale, excuse or decision record, then delete it, file an issue for an excuse, and move a decision into an ADR. Lowers the comment ratchet. Use for /delete-comment, "clean up comments", or when check:comments fails.
---

# Delete comments

Code says what it does through names, types and tests. A comment either repeats that, goes out of date, excuses a shortcut
others then copy, or records a decision the code cannot show. Only the last is worth keeping, and it belongs in an ADR.

## Tools

```bash
node scripts/comments/comment-inventory.mjs            # totals: prose comments, files, lines a full deletion sheds
node scripts/comments/list-comments.mjs <path>...      # each comment as file:line, its text, and the code under it
node scripts/comments/delete-comments.mjs <file:line>... # delete those comments, code untouched
npm run check:comments                                 # the ratchet; `-- --update` banks reductions
```

Directives are not prose and are never listed or deleted: eslint and TypeScript pragmas, `@vitest-environment`, the
query audit's `QUERY_AUDIT_*` reasons, and the `Query budget:` note `check:boundaries` requires in query files.

## Steps

1. Pick a slice, usually one workspace or folder, and run `list-comments` on it.
2. Classify every comment:
   - **Tautology:** repeats the name, signature, type or the next line. Delete.
   - **Stale:** describes code, routes, tickets, bugs or designs that no longer exist ("used to", "previously", "legacy
     editor", a fixed ticket number). Delete.
   - **Excuse:** justifies a shortcut: "for now", "temporary", "compatibility", "kept so existing callers", a fallback for
     old rows, a dead prop. Delete it and file an issue that names the shortcut, where it lives and what removing it
     needs. One issue per shortcut; group comments that excuse the same one.
   - **Decision record:** a non-obvious why the code cannot say: a domain rule with its reason, a security or concurrency
     choice, a deliberate trade-off. Move it into the ADR that owns the area (ADR-0001 frontend, ADR-0003 backend,
     ADR-0010 floor plans, ADR-0011 contracts, ADR-0012 overlays), or into ADR-0013's register when none does. Then delete
     the comment.
3. Before deleting, ask whether a better name, a type or a test would carry the meaning. Make that change when it is
   small.
4. Delete with `delete-comments.mjs`, then run the workspace typecheck and tests. A deleted JSDoc can leave an exported
   symbol unexplained, which is the point: rename it if it is unclear.
5. Run `npm run check:comments -- --update` to bank the reduction, and commit the lower baseline with the change.

## Rules

- New code adds no prose comments. `check:comments` fails when a file gains one.
- An ADR entry states the decision in the present tense, with no history ("we used to", "since PR X").
- Decide each comment on its own. When unsure between tautology and decision, delete; a real decision costs one line in
  an ADR.
