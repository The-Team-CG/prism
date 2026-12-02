-- prism-owner: event-lifecycle
-- prism-kind: data
-- prism-risk: medium

-- A wrap-up completed before the supplier egress and billing draft sections existed records them as complete, with
-- the wrap-up's own completion time, so every stored wrap-up has all of its sections. Touches only event_lifecycle
-- tables and deletes nothing.
UPDATE "event_lifecycle"."event_wrap_ups"
SET "sections" = "sections" || jsonb_build_object(
    'supplierEgress', jsonb_build_object(
        'status', 'complete',
        'evidence', 'Completed before this section existed',
        'completedAt', to_char("completed_at", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    ),
    'billingDraft', jsonb_build_object(
        'status', 'complete',
        'evidence', 'Completed before this section existed',
        'completedAt', to_char("completed_at", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'items', '[]'::jsonb
    )
)
WHERE "completed_at" IS NOT NULL AND NOT ("sections" ? 'supplierEgress');
