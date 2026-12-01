-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: medium

-- UAT PRO-4: PMCM attaches event files to a quote request; every supplier in the round can download them from their link.
-- AlterTable
ALTER TABLE "commercial"."quote_rounds" ADD COLUMN "file_object_ids" TEXT[] DEFAULT ARRAY[]::TEXT[];
