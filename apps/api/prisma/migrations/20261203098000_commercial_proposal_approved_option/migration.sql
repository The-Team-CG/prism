-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- UAT 5.1: the client approves Option A or Option B of a two-package proposal; the conforme and billing follow it.
-- AlterTable
ALTER TABLE "commercial"."proposal_versions" ADD COLUMN     "approved_option" TEXT;

-- A proposal already approved with one package was approved as Option A. A two-package proposal approved before the
-- client could choose stays unset: PMCM settles the option with the client.
UPDATE "commercial"."proposal_versions" AS v
SET "approved_option" = 'A'
FROM "event_lifecycle"."events" AS e
WHERE e."id" = v."event_id"
  AND e."proposal_client_status" = 'approved'
  AND v."status" = 'issued'
  AND v."alternative_cost_estimate_id" IS NULL;
