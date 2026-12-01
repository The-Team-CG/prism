-- prism-owner: event-lifecycle
-- prism-kind: mixed
-- prism-risk: low

-- A file PMCM asks for now carries what to send, which checklist it came from, how many days before the event it is
-- due (so it moves with a postponement), and who has been told about it.
ALTER TABLE "event_lifecycle"."file_requirements"
    ADD COLUMN "instructions" TEXT,
    ADD COLUMN "from_checklist" TEXT,
    ADD COLUMN "due_offset_days" INTEGER,
    ADD COLUMN "announced_to" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Requests made before this change already show in their senders' portals: mark their current senders as told, so
-- the first sweep after deploying does not announce every open request again.
UPDATE "event_lifecycle"."file_requirements" AS r
SET "announced_to" = CASE r."owner_role"
    WHEN 'client' THEN ARRAY['client']
    WHEN 'coordinator' THEN ARRAY['coordinator']
    WHEN 'supplier' THEN ARRAY(
        SELECT DISTINCT 'supplier:' || q."supplier_id"
        FROM "commercial"."quote_requests" AS q
        WHERE q."event_id" = r."event_id" AND q."status" = 'selected' AND q."supplier_id" IS NOT NULL
    )
    ELSE ARRAY[]::TEXT[]
END
WHERE r."is_custom" = true;
