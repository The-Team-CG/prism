-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- UAT 5.1: the client approves Option A or Option B of a two-package proposal; the conforme and billing follow it.
-- AlterTable
ALTER TABLE "commercial"."proposal_versions" ADD COLUMN     "approved_option" TEXT;

-- A proposal already approved with one package was approved as Option A. A two-package proposal approved before the
-- client could choose stays unset: PMCM settles the option with the client.
-- The client's decision lives on the event (event-lifecycle); the migration policy lists this read as coordinated.
UPDATE "commercial"."proposal_versions"
SET "approved_option" = 'A'
WHERE "status" = 'issued'
  AND "alternative_cost_estimate_id" IS NULL
  AND "event_id" IN (SELECT "id" FROM "event_lifecycle"."events" WHERE "proposal_client_status" = 'approved');
