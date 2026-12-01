-- prism-owner: operations
-- prism-kind: schema
-- prism-risk: medium

-- AlterTable: who marked a coordinator's attendance, shown on the live desk (UAT 9.7).
ALTER TABLE "operations"."coordinator_assignments" ADD COLUMN "attendance_marked_by" TEXT NOT NULL DEFAULT '';
