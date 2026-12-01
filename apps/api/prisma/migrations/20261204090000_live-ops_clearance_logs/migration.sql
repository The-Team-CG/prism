-- prism-owner: live-ops
-- prism-kind: schema
-- prism-risk: medium

-- CreateTable: UAT 10.4, asset returns and venue clearance logged at egress, with who handled each.
CREATE TABLE "live_ops"."clearance_logs" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "belongs_to" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "handled_by" TEXT NOT NULL,
    "handled_by_role" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clearance_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "clearance_logs_event_id_created_at_idx" ON "live_ops"."clearance_logs"("event_id", "created_at");
