-- prism-owner: event-lifecycle
-- prism-kind: schema
-- prism-risk: medium

-- PMCM asks a client for missing inquiry details by email. The client answers from a token link; one reminder may issue a
-- second token, so both hashes are kept.
CREATE TABLE "event_lifecycle"."inquiry_info_requests" (
    "id" TEXT NOT NULL,
    "inquiry_id" TEXT NOT NULL,
    "fields" TEXT[],
    "note" TEXT NOT NULL DEFAULT '',
    "token_hash" TEXT NOT NULL,
    "reminder_token_hash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "asked_by" TEXT NOT NULL,
    "asked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reminded_at" TIMESTAMP(3),
    "answered_at" TIMESTAMP(3),
    "answer_message" TEXT NOT NULL DEFAULT '',
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inquiry_info_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "inquiry_info_requests_token_hash_key" ON "event_lifecycle"."inquiry_info_requests"("token_hash");
CREATE UNIQUE INDEX "inquiry_info_requests_reminder_token_hash_key" ON "event_lifecycle"."inquiry_info_requests"("reminder_token_hash");
CREATE INDEX "inquiry_info_requests_inquiry_asked_idx" ON "event_lifecycle"."inquiry_info_requests"("inquiry_id", "asked_at");
CREATE INDEX "inquiry_info_requests_status_asked_idx" ON "event_lifecycle"."inquiry_info_requests"("status", "asked_at");

ALTER TABLE "event_lifecycle"."inquiry_info_requests" ADD CONSTRAINT "inquiry_info_requests_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "event_lifecycle"."inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
