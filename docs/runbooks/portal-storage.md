---
type: "Playbook"
title: "Portal file storage"
status: canonical
---
# Portal file storage

## Summary

- **Default:** Storage is unconfigured. Configure a provider explicitly.
- **Evidence:** A pending upload or metadata record never proves file receipt.
- **Production state:** The repository configures no hosted bucket or credentials.

## Local development

Set `PRISM_STORAGE_PROVIDER=local` and `PRISM_STORAGE_LOCAL_DIRECTORY` to an
absolute directory in the checkout's ignored `.local-dev` folder. Start the API
against a prepared local database. The API authenticates upload/download bytes
and verifies actual size, SHA-256, and supported content before confirmation.
Local disk storage is suitable for development; it is not durable deployment
storage for a serverless API. To exercise the Supabase adapter locally instead,
set `PRISM_LOCAL_SUPABASE_STORAGE=1` before `start-prism.cmd`; the wrapper starts
Supabase Storage with a private bucket (see [Docker development](docker-dev-testing.md)).

## Private Supabase storage

Create a private bucket in the intended Supabase project. Configure these
server-only variables through the deployment secret store:

| Variable | Value |
| --- | --- |
| `PRISM_STORAGE_PROVIDER` | `supabase` |
| `PRISM_STORAGE_SUPABASE_URL` | Project URL |
| `PRISM_STORAGE_SUPABASE_SERVICE_ROLE_KEY` | Server service-role credential |
| `PRISM_STORAGE_SUPABASE_BUCKET` | Private bucket name |

Never prefix a service credential with `NEXT_PUBLIC_`. Do not commit it, put it
in portal configuration, or expose bucket-wide public read policies. Configure
bucket size/content rules to match the shared upload contract.

The API authorizes an immutable object and returns a short-lived provider
upload capability. The portal transfers bytes directly to the provider, then
asks the API to confirm them. Confirmation reads the provider bytes, verifies
the declaration and content, and rechecks actor/event policy before binding.
Downloads require a fresh scoped API authorization. Signed URLs are bearer
capabilities; keep them out of logs and analytics.

Uploads that never finished (requested or failed and untouched for three days)
are removed every six hours with their partial provider bytes; a retry of the
same upload still resumes. `PRISM_DISABLE_ABANDONED_UPLOAD_CLEANUP_JOB=1` turns
the sweep off. Confirmed files are never removed by it.

Generic storage deletion rejects supplier document objects, which may be bound
to immutable contract or creative submissions. Correcting evidence creates a
new version. Retention and privacy disposal use their separate owner workflow.

Direct transfer is required for larger files on Vercel: its function payload
limit is 4.5 MB. Supabase signed upload capabilities expire after two hours.
See [Vercel limits](https://vercel.com/docs/functions/limitations) and
[Supabase signed uploads](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl).

## Private S3-compatible storage

Any S3-compatible bucket works: AWS S3, Cloudflare R2, MinIO, Backblaze B2, or
Supabase Storage through its S3 endpoint. The API signs short-lived URLs itself
(AWS Signature Version 4, path-style), so moving between these providers is a
configuration change plus copying the objects with their keys unchanged.

| Variable | Value |
| --- | --- |
| `PRISM_STORAGE_PROVIDER` | `s3` |
| `PRISM_STORAGE_S3_ENDPOINT` | Endpoint URL, with any base path, such as `https://<account>.r2.cloudflarestorage.com`, `https://s3.<region>.amazonaws.com` or `https://<project>.supabase.co/storage/v1/s3` |
| `PRISM_STORAGE_S3_REGION` | Bucket region; `auto` for R2 |
| `PRISM_STORAGE_S3_BUCKET` | Private bucket name |
| `PRISM_STORAGE_S3_ACCESS_KEY_ID`, `PRISM_STORAGE_S3_SECRET_ACCESS_KEY` | Server-only key limited to that bucket |
| `PRISM_STORAGE_S3_SESSION_TOKEN` | Only for temporary credentials |

Upload URLs last two hours and download URLs fifteen minutes. Browsers send the
bytes straight to the bucket with `PUT`, so the bucket's CORS rules must allow
`PUT` and `GET` with a `Content-Type` header from each portal origin. Keep the
bucket private; signed URLs are the only read path.

The showcase seed writes files only through `local` or `supabase` storage. Seed
an S3-backed environment by copying its objects after seeding, or seed through
Supabase's S3 endpoint with the `supabase` settings.

## Activation verification

1. Apply reviewed migrations to the intended database through the normal
   migration process. Keep the bucket and API environment aligned.
2. Upload a supported file through each affected role. Refresh the screen and
   download it. Compare downloaded bytes with the original.
3. Verify a second actor cannot list, confirm, or download that object. Verify
   suppliers cannot see competing assignments or client-private documents.
4. Interrupt a transfer and retry it. Confirm a failed/pending transfer does
   not satisfy a document requirement. Replacing a file must create a new
   object/version; it must not overwrite confirmed content.
5. Reject a checksum mismatch, invalid content, and archived-event write. Check
   workflow history and audit evidence after successful confirmation.
6. Exercise a direct upload larger than 4.5 MB in the deployed role portal and
   API environment. Provider mocks and local storage cannot prove that path.

Record the environment and results before claiming hosted activation. Retention,
backup/restore, malware scanning, legal hold, and external document delivery
need their own operational decisions and evidence.
