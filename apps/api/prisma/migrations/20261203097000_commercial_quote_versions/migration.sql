-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- A supplier updates their quote freely until the deadline; after it, only when PMCM asks for a revised quote, as many
-- times as PMCM asks. Every version is kept, the request carries PMCM's open ask, and the quote keeps the amount before
-- its latest version so PMCM sees what changed.
-- AlterTable
ALTER TABLE "commercial"."quote_requests" ADD COLUMN     "revision_due_at" TIMESTAMPTZ(6),
ADD COLUMN     "revision_note" TEXT;

-- AlterTable
ALTER TABLE "commercial"."quotes" ADD COLUMN     "previous_amount" INTEGER;

-- CreateTable
CREATE TABLE "commercial"."quote_versions" (
    "id" TEXT NOT NULL,
    "quote_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "inclusions" JSONB NOT NULL DEFAULT '[]',
    "payment_terms" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "asked_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quote_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quote_versions_quote_version_key" ON "commercial"."quote_versions"("quote_id", "version_number");

-- AddForeignKey
ALTER TABLE "commercial"."quote_versions" ADD CONSTRAINT "quote_versions_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "commercial"."quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Each existing quote keeps what it holds today as its current version. Earlier versions were overwritten in place and
-- cannot be recovered.
INSERT INTO "commercial"."quote_versions" ("id", "quote_id", "version_number", "amount", "inclusions", "payment_terms", "notes", "created_at")
SELECT 'qv_' || q."id" || '_' || q."revision_number", q."id", q."revision_number", q."amount", q."inclusions", q."payment_terms", q."notes", COALESCE(q."revised_at", q."created_at")
FROM "commercial"."quotes" AS q;
