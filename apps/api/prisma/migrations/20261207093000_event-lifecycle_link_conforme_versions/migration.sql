-- prism-owner: event-lifecycle
-- prism-kind: data
-- prism-risk: medium

-- A conforme version names its event from the moment it is prepared. Versions prepared before that take the event of
-- their inquiry. Fills an empty column only; touches only event_lifecycle tables and deletes nothing.
UPDATE "event_lifecycle"."conforme_executions"
SET "event_id" = "event_lifecycle"."events"."id"
FROM "event_lifecycle"."events"
WHERE "event_lifecycle"."conforme_executions"."event_id" IS NULL
  AND "event_lifecycle"."events"."inquiry_id" = "event_lifecycle"."conforme_executions"."inquiry_id";
