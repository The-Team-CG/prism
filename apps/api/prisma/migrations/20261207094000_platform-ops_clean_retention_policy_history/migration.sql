-- prism-owner: platform-ops
-- prism-kind: data
-- prism-risk: medium

-- Retention policy history keeps only well-formed entries, so it parses strictly: an entry missing a field or holding
-- the wrong type goes, an unknown action reads as review_anonymize as it always has, and a non-array history becomes
-- empty. Touches only platform_ops tables.
UPDATE "platform_ops"."retention_policies"
SET "history" = CASE
    WHEN jsonb_typeof("history") <> 'array' THEN '[]'::jsonb
    ELSE COALESCE((
        SELECT jsonb_agg(
            "entry" || jsonb_build_object(
                'action', CASE WHEN "entry" ->> 'action' = 'review_delete' THEN 'review_delete' ELSE 'review_anonymize' END
            )
            ORDER BY "position"
        )
        FROM jsonb_array_elements("history") WITH ORDINALITY AS "item"("entry", "position")
        WHERE jsonb_typeof("entry") = 'object'
          AND jsonb_typeof("entry" -> 'revision') = 'number'
          AND jsonb_typeof("entry" -> 'changedBy') = 'string'
          AND jsonb_typeof("entry" -> 'changedAt') = 'string'
          AND jsonb_typeof("entry" -> 'reason') = 'string'
          AND jsonb_typeof("entry" -> 'enabled') = 'boolean'
          AND jsonb_typeof("entry" -> 'periodDays') = 'number'
          AND jsonb_typeof("entry" -> 'action') = 'string'
    ), '[]'::jsonb)
END;
