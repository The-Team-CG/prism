-- prism-owner: event-lifecycle
-- prism-kind: mixed
-- prism-risk: medium

-- The public inquiry form's answers become columns PMCM can read, sort and correct. Earlier inquiries carried them as
-- "Label: value" lines at the top of the message; those lines are copied into the new columns and the message is kept.
ALTER TABLE "event_lifecycle"."inquiries"
    ADD COLUMN "phone" TEXT,
    ADD COLUMN "expected_guests" INTEGER,
    ADD COLUMN "venue_area" TEXT,
    ADD COLUMN "venue_city" TEXT,
    ADD COLUMN "venue_status" TEXT,
    ADD COLUMN "date_flexibility" TEXT,
    ADD COLUMN "budget_range" TEXT,
    ADD COLUMN "reply_priority" TEXT;

CREATE TABLE "event_lifecycle"."inquiry_detail_changes" (
    "id" TEXT NOT NULL,
    "inquiry_id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "from_value" TEXT NOT NULL,
    "to_value" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "changed_by" TEXT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inquiry_detail_changes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "inquiry_detail_changes_inquiry_changed_idx" ON "event_lifecycle"."inquiry_detail_changes"("inquiry_id", "changed_at");

UPDATE "event_lifecycle"."inquiries"
SET
    "phone" = parsed_phone,
    "expected_guests" = CASE WHEN parsed_guests ~ '^[0-9]{1,6}$' AND parsed_guests::INTEGER > 0 THEN parsed_guests::INTEGER END,
    "venue_area" = parsed_venue_area,
    "venue_city" = parsed_venue_city,
    "venue_status" = parsed_venue_status,
    "date_flexibility" = parsed_date_flexibility,
    "budget_range" = parsed_budget_range,
    "reply_priority" = parsed_reply_priority
FROM (
    SELECT
        "id" AS parsed_id,
        NULLIF(NULLIF(btrim(substring("message" FROM '(?:^|\n)Phone: ([^\n]*)')), ''), 'Not provided') AS parsed_phone,
        btrim(substring("message" FROM '(?:^|\n)Expected guests: ([^\n]*)')) AS parsed_guests,
        NULLIF(NULLIF(btrim(substring("message" FROM '(?:^|\n)Venue area: ([^\n]*)')), ''), 'Not provided') AS parsed_venue_area,
        NULLIF(NULLIF(btrim(substring("message" FROM '(?:^|\n)Venue or city: ([^\n]*)')), ''), 'Not provided') AS parsed_venue_city,
        NULLIF(NULLIF(btrim(substring("message" FROM '(?:^|\n)Venue status: ([^\n]*)')), ''), 'Not provided') AS parsed_venue_status,
        NULLIF(NULLIF(btrim(substring("message" FROM '(?:^|\n)Date flexibility: ([^\n]*)')), ''), 'Not provided') AS parsed_date_flexibility,
        NULLIF(NULLIF(btrim(substring("message" FROM '(?:^|\n)Budget range: ([^\n]*)')), ''), 'Not provided') AS parsed_budget_range,
        NULLIF(NULLIF(btrim(substring("message" FROM '(?:^|\n)Inquiry priority: ([^\n]*)')), ''), 'Not provided') AS parsed_reply_priority
    FROM "event_lifecycle"."inquiries"
    WHERE "message" LIKE '%Client notes:%'
) AS parsed
WHERE "id" = parsed_id;
