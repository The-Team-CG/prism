-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: high

-- UAT 4.7: the client and PMCM talk about the proposal in one conversation per event, in Messages, instead of a
-- separate comment list. A thread's topic marks the conversation the system keeps for that purpose.
-- AlterTable
ALTER TABLE "commercial"."communication_threads" ADD COLUMN "topic" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "communication_threads_event_id_topic_key" ON "commercial"."communication_threads"("event_id", "topic");

-- Each event with proposal comments gets its proposal conversation, started by the first commenter.
INSERT INTO "commercial"."communication_threads" ("id", "event_id", "subject", "topic", "status", "created_by", "created_at", "updated_at")
SELECT 'thread_proposal_' || "event_id", "event_id", 'Proposal', 'proposal', 'open', COALESCE("author_id", 'system'), "created_at", "last_comment_at"
FROM (
  SELECT DISTINCT ON ("event_id") "event_id", "author_id", "created_at", MAX("created_at") OVER (PARTITION BY "event_id") AS "last_comment_at"
  FROM "commercial"."proposal_comments"
  ORDER BY "event_id", "created_at", "id"
) AS "first_comments";

-- Members: everyone who commented. Accounts live in identity-access, so the PMCM admins and the event's client
-- contacts join, and emails fill in, when the conversation is next opened from the proposal page.
INSERT INTO "commercial"."communication_participants" ("id", "thread_id", "actor_id", "actor_role", "actor_email", "active", "added_at")
SELECT DISTINCT ON ("event_id", "author_id")
       'participant_proposal_' || md5('thread_proposal_' || "event_id" || ':' || "author_id"), 'thread_proposal_' || "event_id", "author_id", "author_role", NULL, true, now()
FROM "commercial"."proposal_comments"
WHERE "author_id" IS NOT NULL
ORDER BY "event_id", "author_id", "created_at"
ON CONFLICT ("thread_id", "actor_id") DO NOTHING;

-- Every comment becomes a message, noting the proposal version it was about.
INSERT INTO "commercial"."communication_messages" ("id", "thread_id", "sender_id", "sender_role", "sender_email", "body", "payload_hash", "idempotency_key", "created_at")
SELECT 'msg_proposal_' || "commercial"."proposal_comments"."id", 'thread_proposal_' || "commercial"."proposal_comments"."event_id",
       COALESCE("commercial"."proposal_comments"."author_id", 'system'), "commercial"."proposal_comments"."author_role", NULL,
       'On version ' || "commercial"."proposal_versions"."version_number" || ': ' || "commercial"."proposal_comments"."body",
       md5("commercial"."proposal_comments"."id" || ':' || "commercial"."proposal_comments"."body"),
       'proposal-comment:' || "commercial"."proposal_comments"."id", "commercial"."proposal_comments"."created_at"
FROM "commercial"."proposal_comments"
JOIN "commercial"."proposal_versions" ON "commercial"."proposal_versions"."id" = "commercial"."proposal_comments"."proposal_version_id";

-- DropTable
DROP TABLE "commercial"."proposal_comments";
