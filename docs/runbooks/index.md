# Runbooks

* [Developer checks and CI](developer-checks.md) - explicit compiler ownership, architecture lint, pre-push checks, affected task selection, and isolated hosted jobs.
* [Environments and fixture commands](environments-and-fixtures.md) - explicit target selection, repeatable accounts/UAT scenarios, and read-only migration comparison.
* [Docker development and testing](docker-dev-testing.md) - local Docker modes, ports, environment files, and troubleshooting.
* [Database migrations](database-migrations.md) - Prisma migration ownership, preflight, deployment, drift diagnosis, and recovery.
* [Audit-chain repair](audit-chain-repair.md) - backup-gated, single-chain rehashing for preproduction JSONB hash-order corruption.
* [Database roles and audit privileges](database-privileges.md) - intended runtime, migration and maintenance privileges, append-only audit evidence, and the queries that verify real grants.
* [Parallel worktrees](parallel-worktrees.md) - checkout-derived dev ports and junction-safe worktree teardown.
* [Portal file storage](portal-storage.md) - local/private bucket configuration, verified attachments, and activation checks.
* [Portal accounts](portal-accounts.md) - local fixture accounts and role-boundary notes.
* [Deployment secrets](deployment-secrets.md) - GitHub Actions secrets, variables, provider targets, and deployment verification.
* [Production environment](production-environment.md) - itsandbox.site domain plan, paste-ready API and portal env files, and post-deploy checks.
* [Vercel services](vercel-services.md) - proposed single-project service routes, API bindings, builds and operational limits.
* [AI provider routing](ai-provider-routing.md) - provider/model selection, data-policy gates, and qualification evidence.
* [External integrations](external-integrations.md) - Viber bot and Canva templates: variables, provider setup and verification.
* [Operational communications](operational-communications.md) - recipient-level delivery, in-app notices, acknowledgments, provider outcomes, escalation, and how to verify them.

Runbooks describe current procedures and required evidence. They do not
authorize destructive database actions or imply staging/production deployment.
