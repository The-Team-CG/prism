-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: medium

-- AlterTable: who reported a supplier's event-day status, shown on the live desk (UAT 9.7).
ALTER TABLE "commercial"."quote_requests" ADD COLUMN "event_day_status_by" TEXT NOT NULL DEFAULT '';
