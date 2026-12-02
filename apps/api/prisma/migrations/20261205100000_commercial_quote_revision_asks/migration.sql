-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: medium

-- A supplier updates their quote freely until the deadline; after it, only when PMCM asks for a revised quote, as many
-- times as PMCM asks. The request carries PMCM's open ask, each version records the ask it answered, and the quote keeps
-- the amount before its latest version so PMCM sees what changed. Builds on the quote_versions table.
-- AlterTable
ALTER TABLE "commercial"."quote_requests" ADD COLUMN     "revision_due_at" TIMESTAMPTZ(6),
ADD COLUMN     "revision_note" TEXT;

-- AlterTable
ALTER TABLE "commercial"."quotes" ADD COLUMN     "previous_amount" INTEGER;

-- AlterTable
ALTER TABLE "commercial"."quote_versions" ADD COLUMN     "asked_note" TEXT;
