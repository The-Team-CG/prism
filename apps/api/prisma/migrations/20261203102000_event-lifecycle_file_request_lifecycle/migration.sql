-- prism-owner: event-lifecycle
-- prism-kind: mixed
-- prism-risk: medium

-- A file PMCM asks for now carries what to send, which checklist it came from, how many days before the event it is
-- due (so it moves with a postponement), and who has been told about it.
ALTER TABLE "event_lifecycle"."file_requirements"
    ADD COLUMN "instructions" TEXT,
    ADD COLUMN "from_checklist" TEXT,
    ADD COLUMN "due_offset_days" INTEGER,
    ADD COLUMN "announced_to" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Requests made before this change already show in their senders' portals: mark the client and coordinators as told,
-- so the first sweep after deploying does not announce those again. Bookings live in commercial, so booked suppliers
-- hear once about the supplier requests already open.
UPDATE "event_lifecycle"."file_requirements"
SET "announced_to" = CASE "owner_role"
    WHEN 'client' THEN ARRAY['client']
    WHEN 'coordinator' THEN ARRAY['coordinator']
    ELSE ARRAY[]::TEXT[]
END
WHERE "is_custom" = true;
