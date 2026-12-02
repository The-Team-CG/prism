# P.R.I.S.M documentation

`AGENTS.md` is the entrypoint and holds the hard rules. This folder holds what the code cannot say for itself.

| Folder | Holds |
| --- | --- |
| [Architecture](architecture/index.md) | Runtime topology, context seams, persistence ownership and the accepted decisions (ADRs). |
| [Product](product/index.md) | What the system does today, the feature ledger, workflow rules and the AI data policy. |
| [Runbooks](runbooks/index.md) | Procedures: checks, environments and fixtures, migrations, storage, accounts, deployment, integrations. |

Elsewhere: [`../README.md`](../README.md) (setup), [`../GLOSSARY.md`](../GLOSSARY.md) (domain language),
[`../CHANGELOG.md`](../CHANGELOG.md) (release-visible changes), [`../uat/README.md`](../uat/README.md) (UAT form), and the
browser and lifecycle suites in [`../scripts/e2e/`](../scripts/e2e/).

## Rules for these docs

- A doc states how the system is now. History lives in Git and `CHANGELOG.md`; docs do not cite retired documents,
  former designs or merged decisions.
- A rule a script already checks gets one line and the command, not a copy of the rule.
- Frontmatter is `type`, `title` and `status`; an ADR adds `decision_date`.
- A plan or spec lives only while its work is open. When it ships, move its lasting decisions into an ADR, the feature
  ledger or a runbook, and delete it.
