-- prism-owner: platform-ops
-- prism-kind: schema
-- prism-risk: medium
-- AlterTable
ALTER TABLE "platform_ops"."ai_approval_records" ADD COLUMN     "verified_at" TIMESTAMP(3),
ADD COLUMN     "verified_outcome" TEXT,
ADD COLUMN     "verify_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "platform_ops"."ai_action_runs" ADD COLUMN     "result_ref" TEXT;

-- CreateIndex
CREATE INDEX "ai_approval_records_feature_status_verify_at_idx" ON "platform_ops"."ai_approval_records"("feature_name", "status", "verify_at");

