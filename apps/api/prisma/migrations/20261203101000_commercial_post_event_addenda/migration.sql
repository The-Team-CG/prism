-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- UAT CON-4: extra charges and waivers after the event go on a post-event addendum that PMCM and the client sign; the
-- client's signature issues the supplementary billing statement. A charge need not come from an urgent issue.
CREATE TABLE "commercial"."post_event_addenda" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'awaiting_client',
    "document" JSONB NOT NULL,
    "document_content" TEXT NOT NULL,
    "document_sha256" TEXT NOT NULL,
    "signatures" JSONB NOT NULL DEFAULT '[]',
    "billing_source_id" TEXT,
    "statement_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "post_event_addenda_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "post_event_addenda_event_version_key" ON "commercial"."post_event_addenda"("event_id", "version_number");

ALTER TABLE "commercial"."additional_billings" ADD COLUMN "addendum_id" TEXT,
ALTER COLUMN "urgent_issue_id" DROP NOT NULL;

CREATE INDEX "additional_billings_addendum_id_idx" ON "commercial"."additional_billings"("addendum_id");

ALTER TABLE "commercial"."additional_billings" ADD CONSTRAINT "additional_billings_addendum_id_fkey" FOREIGN KEY ("addendum_id") REFERENCES "commercial"."post_event_addenda"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Charges issued before addenda were billed against their billing source already.
UPDATE "commercial"."additional_billings" SET "status" = 'billed' WHERE "status" = 'issued';
