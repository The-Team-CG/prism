-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: medium

-- Every supplier quotes in the supplier portal, signed in. The links that opened a quote request without signing in
-- are gone, and with them their token, expiry and revocation.
-- DropIndex
DROP INDEX "commercial"."quote_requests_access_token_key";

-- AlterTable
ALTER TABLE "commercial"."quote_requests" DROP COLUMN "access_token",
DROP COLUMN "access_token_expires_at",
DROP COLUMN "access_token_revoked_at";
