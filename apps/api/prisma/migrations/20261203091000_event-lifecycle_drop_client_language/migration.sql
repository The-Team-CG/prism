-- prism-owner: event-lifecycle
-- prism-kind: schema
-- prism-risk: medium

-- FR-55 removed: every automated client message is in English, so an inquiry no longer stores a message language.
-- AlterTable
ALTER TABLE "event_lifecycle"."inquiries" DROP COLUMN "preferred_language";
