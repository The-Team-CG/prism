-- prism-owner: commercial
-- prism-kind: data
-- prism-risk: medium

-- Superseded milestones from before statement links name the statement they belonged to: an event's first invoice,
-- the one corrections chain from. Quotes and quote requests name their directory category by id, matched on the
-- category's name. Fills empty columns only; touches only commercial tables and deletes nothing.
UPDATE "commercial"."payment_milestones"
SET "statement_id" = (
    SELECT "commercial"."billing_statements"."id"
    FROM "commercial"."billing_statements"
    WHERE "commercial"."billing_statements"."event_id" = "commercial"."payment_milestones"."event_id"
      AND "commercial"."billing_statements"."supersedes_statement_id" IS NULL
      AND "commercial"."billing_statements"."status" = 'superseded'
    ORDER BY "commercial"."billing_statements"."generated_at", "commercial"."billing_statements"."id"
    LIMIT 1
)
WHERE "superseded_at" IS NOT NULL AND "statement_id" IS NULL;

UPDATE "commercial"."quotes"
SET "category_id" = "commercial"."supplier_categories"."id"
FROM "commercial"."supplier_categories"
WHERE "commercial"."quotes"."category_id" IS NULL
  AND lower(trim("commercial"."quotes"."category")) = lower(trim("commercial"."supplier_categories"."name"));

UPDATE "commercial"."quote_requests"
SET "category_id" = "commercial"."supplier_categories"."id"
FROM "commercial"."supplier_categories"
WHERE "commercial"."quote_requests"."category_id" IS NULL
  AND lower(trim("commercial"."quote_requests"."category")) = lower(trim("commercial"."supplier_categories"."name"));
