-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- UAT 4.7: the client reads the proposal's estimate lines (without item prices), in the order PMCM entered them.
-- AlterTable
ALTER TABLE "commercial"."cost_estimate_lines" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

-- Lines added from a selected supplier quote were named "<supplier> quote". Clients now read the lines, so these are
-- renamed for their category, as new ones are, and the supplier's name stays with PMCM.
UPDATE "commercial"."cost_estimate_lines" AS line
SET "description" = line."category" || ' package'
FROM "commercial"."cost_estimates" AS estimate, "commercial"."quotes" AS quote
WHERE line."estimate_id" = estimate."id"
  AND quote."event_id" = estimate."event_id"
  AND line."description" = quote."supplier_name" || ' quote';
