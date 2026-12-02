-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- UAT 4.7: the client reads the proposal's estimate lines (without item prices), in the order PMCM entered them.
-- AlterTable
ALTER TABLE "commercial"."cost_estimate_lines" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

-- Lines added from a selected supplier quote were named "<supplier> quote". Clients now read the lines, so these are
-- renamed for their category, as new ones are, and the supplier's name stays with PMCM.
UPDATE "commercial"."cost_estimate_lines"
SET "description" = "category" || ' package'
WHERE EXISTS (
  SELECT 1
  FROM "commercial"."cost_estimates"
  JOIN "commercial"."quotes" ON "commercial"."quotes"."event_id" = "commercial"."cost_estimates"."event_id"
  WHERE "commercial"."cost_estimates"."id" = "commercial"."cost_estimate_lines"."estimate_id"
    AND "commercial"."cost_estimate_lines"."description" = "commercial"."quotes"."supplier_name" || ' quote'
);
