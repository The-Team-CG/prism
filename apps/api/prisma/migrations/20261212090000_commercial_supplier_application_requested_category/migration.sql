-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: medium

-- AlterTable: the service an applicant typed when none of PMCM's categories fit. PMCM picks the listed category
-- when approving the application.
ALTER TABLE "commercial"."supplier_applications" ADD COLUMN "requested_category" TEXT NOT NULL DEFAULT '';
