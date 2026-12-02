-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- Every applied payment names the receipt it came from. Payment workflows already write the receipt; a record without
-- one (only fixture data) becomes its own receipt first, as the receipt ledger migration did, and then the column is
-- required. Touches only commercial tables and deletes nothing.
INSERT INTO "commercial"."payment_receipts" (
    "id", "amount", "received_date", "method", "reference_number", "event_id", "notes", "status", "recorded_by", "created_at", "updated_at"
)
SELECT 'prcp_legacy_' || "id", "amount_received", "payment_date", "payment_method", "reference_number", "event_id",
       'Carried over from a payment record made before receipts existed. No evidence on file.', 'recorded', 'Migration', "recorded_at", "recorded_at"
FROM "commercial"."payment_records"
WHERE "receipt_id" IS NULL;

UPDATE "commercial"."payment_records" SET "receipt_id" = 'prcp_legacy_' || "id" WHERE "receipt_id" IS NULL;

-- AlterTable
ALTER TABLE "commercial"."payment_records" ALTER COLUMN "receipt_id" SET NOT NULL;
