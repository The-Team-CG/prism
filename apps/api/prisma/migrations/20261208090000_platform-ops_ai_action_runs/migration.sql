-- prism-owner: platform-ops
-- prism-kind: schema
-- prism-risk: medium
-- AlterTable
ALTER TABLE "platform_ops"."ai_approval_records" ADD COLUMN     "change_type" TEXT,
ADD COLUMN     "decline_note" TEXT,
ADD COLUMN     "decline_reason" TEXT,
ADD COLUMN     "expires_at" TIMESTAMP(3),
ADD COLUMN     "proposed_actions" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "skipped_steps" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- CreateTable
CREATE TABLE "platform_ops"."ai_action_runs" (
    "id" TEXT NOT NULL,
    "approval_record_id" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "actor" TEXT NOT NULL,
    "error" TEXT,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_action_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_action_runs_approval_record_id_step_key" ON "platform_ops"."ai_action_runs"("approval_record_id", "step");

-- AddForeignKey
ALTER TABLE "platform_ops"."ai_action_runs" ADD CONSTRAINT "ai_action_runs_approval_record_id_fkey" FOREIGN KEY ("approval_record_id") REFERENCES "platform_ops"."ai_approval_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

