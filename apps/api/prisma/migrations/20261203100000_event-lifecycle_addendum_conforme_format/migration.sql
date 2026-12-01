-- prism-owner: event-lifecycle
-- prism-kind: mixed
-- prism-risk: medium

-- UAT CON-3: an addendum's conforme is in the conforme's format and signed like it: PMCM signs when sending it, the
-- client's signature completes it.
ALTER TABLE "event_lifecycle"."addendum_conforme_executions" ADD COLUMN "document" JSONB;

-- An addendum conforme prepared before this format keeps its text as the document the client read.
UPDATE "event_lifecycle"."addendum_conforme_executions" SET "document" = jsonb_build_object('kind', 'text', 'text', "document_content");

ALTER TABLE "event_lifecycle"."addendum_conforme_executions" ALTER COLUMN "document" SET NOT NULL;

-- PMCM now signs first. A conforme still waiting for a signature is removed (with any acknowledgment on it); its
-- addendum stays pending and PMCM sends it again in the new format.
DELETE FROM "event_lifecycle"."addendum_conforme_executions" WHERE "status" IN ('awaiting_client', 'awaiting_pmcm');

ALTER TABLE "event_lifecycle"."addendum_conforme_signatures" ADD COLUMN "company_address" TEXT,
ADD COLUMN "mark" JSONB,
ADD COLUMN "phone" TEXT,
ADD COLUMN "title" TEXT;
