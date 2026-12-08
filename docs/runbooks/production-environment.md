---
type: "Runbook"
title: "Production environment on itsandbox.site"
status: active
---
# Production environment on itsandbox.site

Production runs the API on Render and each portal as its own Vercel project, each
deploying from Git through the provider's own integration. This runbook gives the
domain plan, the files to paste, the provider settings and the checks after a
deploy. The GitHub Actions deploy path in [Deployment secrets](deployment-secrets.md)
is optional; it runs only for CI on the `prod` branch. Database steps are in
[Database migrations](database-migrations.md).

## Domains

| Host | Serves | Provider | DNS record |
| --- | --- | --- | --- |
| `itsandbox.site` | client portal: landing, inquiry, client dashboard | Vercel project for `apps/client` | `A` record to the address Vercel shows for the apex |
| `www.itsandbox.site` | redirect to `itsandbox.site` | same Vercel project | `CNAME` to `cname.vercel-dns.com` |
| `pmcm.itsandbox.site` | PMCM event portal | Vercel project for `apps/event` | `CNAME` to `cname.vercel-dns.com` |
| `supplier.itsandbox.site` | supplier portal | Vercel project for `apps/supplier` | `CNAME` to `cname.vercel-dns.com` |
| `guest.itsandbox.site` | guest portal | Vercel project for `apps/guest` | `CNAME` to `cname.vercel-dns.com` |
| `api.itsandbox.site` | API | Render service `prism-api` | `CNAME` to the service's `onrender.com` host |

Use the record values each provider shows when you add the domain; they win
over the defaults above. Resend also needs its own DNS records for
`itsandbox.site` so mail from `no-reply@itsandbox.site` is accepted.

## Files

| File | Paste into |
| --- | --- |
| `deploy/production/api.env.example` | Render `prism-api` > Environment |
| `deploy/production/portals.env.example` | each of the four Vercel projects > Settings > Environment Variables (Production) |

Blank values in the API file are secrets. Fill them in Render, not in the file.
`PRISM_SESSION_SECRET` is at least 32 random characters, for example
`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
Keep it stable: changing it signs everyone out.

The API image carries the Supabase root CA at `apps/api/certs/supabase-root-2021.crt`,
and `DB_SSL_CA_FILE=certs/supabase-root-2021.crt` resolves against the service's
working directory `/app/apps/api`. A database on another provider needs its own CA.

Portal variables are read at build time. Redeploy a portal after changing one.

## Settings that depend on the domain plan

- `PRISM_SESSION_COOKIE_DOMAIN=.itsandbox.site` shares the API's session cookies
  with the portals on sibling subdomains.
- `CORS_ORIGIN` lists the four portal origins. `www` redirects before any API
  call, so it is not listed.
- `PRISM_CLIENT_PORTAL_URL` also hosts the logo that emails load from
  `/email/prism-mark.png`.
- When Resend webhooks are wanted, point one at
  `https://api.itsandbox.site/api/integrations/resend/webhook` and set
  `RESEND_WEBHOOK_SECRET`.

## Deploy by hand

1. Apply migrations from a checkout, with the production file selected:

   ```powershell
   $env:PRISM_ENV_FILE = "<absolute path to the production api env file>"
   npm --workspace prism-api run db:status
   npm --workspace prism-api run db:migrate:deploy
   ```

   The API refuses to start until every migration it ships is applied.
2. Render: create a Web Service from the repository with the Node runtime and
   the repository root as its root directory. Node 26 comes from `.node-version`.

   | Setting | Value |
   | --- | --- |
   | Build command | `npm ci --include=dev && npm --workspace prism-api run db:generate && npx turbo run build --filter=prism-api...` |
   | Start command | `cd apps/api && node dist/apps/api/src/main.js` |
   | Health check path | `/health` |
   | Branch | the branch you release from |

   `--include=dev` is needed because `NODE_ENV=production` otherwise skips the
   build tools. Render supplies `PORT`.
3. Vercel: create one project per portal from the same repository.

   | Setting | Value |
   | --- | --- |
   | Root Directory | `apps/client`, `apps/event`, `apps/guest` or `apps/supplier` |
   | Framework | Next.js |
   | Build command | `cd ../.. && npx turbo run build --filter=@prism/<portal>...` |
   | Production branch | the branch you release from |

   The root `vercel.json` describes the single-project alternative in
   [Vercel services](vercel-services.md); a project rooted in `apps/<portal>`
   does not read it.
4. Deploy the API first, then the portals. A later release applies its new
   migrations (named in `CHANGELOG.md`) before the API deploy that needs them.

## Check after deploying

1. `https://api.itsandbox.site/health` answers 200.
2. Each portal loads over https, and signing in on `pmcm.itsandbox.site` keeps
   the session across a reload.
3. A password reset email arrives from `no-reply@itsandbox.site`, its logo
   loads, and its link opens the right portal.
4. An upload in the client portal can be opened again, which proves storage.
5. Two sign-in attempts from different networks are rate-limited separately,
   which proves `PRISM_TRUST_PROXY` resolves the real client address.
