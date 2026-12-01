-- prism-owner: commercial
-- prism-kind: mixed
-- prism-risk: medium

-- UAT 4.7: the client and PMCM talk about the proposal in one conversation per event, in Messages, instead of a
-- separate comment list. A thread's topic marks the conversation the system keeps for that purpose.
-- AlterTable
ALTER TABLE "commercial"."communication_threads" ADD COLUMN "topic" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "communication_threads_event_id_topic_key" ON "commercial"."communication_threads"("event_id", "topic");

-- Each event with proposal comments gets its proposal conversation, started by the first commenter.
INSERT INTO "commercial"."communication_threads" ("id", "event_id", "subject", "topic", "status", "created_by", "created_at", "updated_at")
SELECT 'thread_proposal_' || first_comment."event_id", first_comment."event_id", 'Proposal', 'proposal', 'open',
       COALESCE(first_comment."author_id", 'system'), first_comment."created_at", latest."created_at"
FROM (
  SELECT DISTINCT ON ("event_id") "event_id", "author_id", "created_at"
  FROM "commercial"."proposal_comments"
  ORDER BY "event_id", "created_at", "id"
) AS first_comment
JOIN (
  SELECT "event_id", MAX("created_at") AS "created_at" FROM "commercial"."proposal_comments" GROUP BY "event_id"
) AS latest ON latest."event_id" = first_comment."event_id";

-- Members: everyone who commented, and every approved PMCM admin. The event's other client contacts join when the
-- conversation is next opened from the proposal page.
INSERT INTO "commercial"."communication_participants" ("id", "thread_id", "actor_id", "actor_role", "actor_email", "active", "added_at")
SELECT 'participant_proposal_' || md5(member."thread_id" || ':' || member."actor_id"), member."thread_id", member."actor_id", member."actor_role", member."actor_email", true, now()
FROM (
  SELECT DISTINCT 'thread_proposal_' || comment."event_id" AS "thread_id", comment."author_id" AS "actor_id", comment."author_role" AS "actor_role", account."email" AS "actor_email"
  FROM "commercial"."proposal_comments" AS comment
  LEFT JOIN "identity_access"."users" AS account ON account."id" = comment."author_id"
  WHERE comment."author_id" IS NOT NULL
  UNION
  SELECT thread."id", admin."id", admin."role", admin."email"
  FROM "commercial"."communication_threads" AS thread
  CROSS JOIN "identity_access"."users" AS admin
  WHERE thread."topic" = 'proposal' AND admin."role" = 'pmcm-admin' AND admin."approval_status" = 'approved'
) AS member
ON CONFLICT ("thread_id", "actor_id") DO NOTHING;

-- Every comment becomes a message, noting the proposal version it was about.
INSERT INTO "commercial"."communication_messages" ("id", "thread_id", "sender_id", "sender_role", "sender_email", "body", "payload_hash", "idempotency_key", "created_at")
SELECT 'msg_proposal_' || comment."id", 'thread_proposal_' || comment."event_id", COALESCE(comment."author_id", 'system'), comment."author_role",
       account."email", 'On version ' || version."version_number" || ': ' || comment."body",
       md5(comment."id" || ':' || comment."body"), 'proposal-comment:' || comment."id", comment."created_at"
FROM "commercial"."proposal_comments" AS comment
JOIN "commercial"."proposal_versions" AS version ON version."id" = comment."proposal_version_id"
LEFT JOIN "identity_access"."users" AS account ON account."id" = comment."author_id";

-- DropTable
DROP TABLE "commercial"."proposal_comments";
