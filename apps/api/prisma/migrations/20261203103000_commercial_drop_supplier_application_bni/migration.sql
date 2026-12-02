-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: high

-- Suppliers no longer say on their application whether they belong to BNI; PMCM sets the BNI flag on the supplier.
-- AlterTable
ALTER TABLE "commercial"."supplier_applications" DROP COLUMN "bni_member";
