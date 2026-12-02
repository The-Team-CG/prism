-- prism-owner: event-lifecycle
-- prism-kind: mixed
-- prism-risk: medium

-- UAT 5.1–5.2: the conforme is PMCM's quotation format built from the approved proposal, signed with a drawn or typed
-- signature: PMCM signs as approver when preparing it, the client signs the conforme page. The signed amounts go on the
-- event so billing issues exactly them.
-- AlterTable
ALTER TABLE "event_lifecycle"."conforme_executions" ADD COLUMN     "document" JSONB;

-- A conforme prepared before this format keeps its text as the document the client read.
UPDATE "event_lifecycle"."conforme_executions" SET "document" = jsonb_build_object('kind', 'text', 'text', "document_content");

ALTER TABLE "event_lifecycle"."conforme_executions" ALTER COLUMN "document" SET NOT NULL;

-- PMCM now signs first, when it prepares a version. An older version still waiting for a signature is replaced: PMCM
-- prepares the conforme again in the new format and signs it.
UPDATE "event_lifecycle"."conforme_executions" SET "status" = 'superseded' WHERE "status" IN ('awaiting_client', 'awaiting_pmcm');

-- AlterTable
ALTER TABLE "event_lifecycle"."conforme_signatures" ADD COLUMN     "company_address" TEXT,
ADD COLUMN     "mark" JSONB,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "title" TEXT;

-- AlterTable
ALTER TABLE "event_lifecycle"."events" ADD COLUMN     "contract_subtotal" INTEGER,
ADD COLUMN     "contract_total" INTEGER,
ADD COLUMN     "contract_vat_amount" INTEGER;
