-- prism-owner: event-lifecycle
-- prism-kind: data
-- prism-risk: medium

-- A postponement keeps the event's status. Events the earlier rule left at "postponed" take back the status they had
-- before it: the newest decision's prior status that was neither a pause nor terminal, else planning. Touches only
-- event_lifecycle tables and deletes nothing.
UPDATE "event_lifecycle"."events"
SET "status" = COALESCE((
    SELECT "event_lifecycle"."event_decisions"."prior_state" ->> 'status'
    FROM "event_lifecycle"."event_decisions"
    WHERE "event_lifecycle"."event_decisions"."event_id" = "event_lifecycle"."events"."id"
      AND "event_lifecycle"."event_decisions"."prior_state" ->> 'status' NOT IN ('postponed', 'date_to_be_confirmed', 'cancelled', 'archived')
    ORDER BY "event_lifecycle"."event_decisions"."decided_at" DESC
    LIMIT 1
), 'planning')
WHERE "status" = 'postponed';
