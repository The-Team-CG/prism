-- prism-owner: platform-ops
-- prism-kind: schema
-- prism-risk: medium
-- CreateTable
CREATE TABLE "platform_ops"."ai_autonomy_settings" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "updated_by" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_autonomy_settings_pkey" PRIMARY KEY ("key")
);

