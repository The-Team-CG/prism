-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- CreateTable: every submitted version of a supplier quote, so revisions no longer overwrite earlier prices.
CREATE TABLE "commercial"."quote_versions" (
    "id" TEXT NOT NULL,
    "quote_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "inclusions" JSONB NOT NULL DEFAULT '[]',
    "payment_terms" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "outside_acceptable_range" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quote_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quote_versions_quote_id_version_number_key" ON "commercial"."quote_versions"("quote_id", "version_number");

-- AddForeignKey
ALTER TABLE "commercial"."quote_versions" ADD CONSTRAINT "quote_versions_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "commercial"."quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: existing quotes keep their current version. Versions a quote overwrote before this change were not stored.
INSERT INTO "commercial"."quote_versions" ("id", "quote_id", "version_number", "amount", "inclusions", "payment_terms", "notes", "outside_acceptable_range", "created_at")
SELECT 'qv_' || "id" || '_' || "revision_number", "id", "revision_number", "amount", "inclusions", "payment_terms", "notes", "outside_acceptable_range", COALESCE("revised_at", "created_at")
FROM "commercial"."quotes";
