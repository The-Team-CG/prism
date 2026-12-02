-- prism-owner: commercial
-- prism-kind: schema
-- prism-risk: high

-- Every supplier quotes in the supplier portal, signed in. The links that opened a quote request without signing in
-- are gone, and with them their token (its unique index goes with the column), expiry and revocation.
-- AlterTable
ALTER TABLE "commercial"."quote_requests" DROP COLUMN "access_token",
DROP COLUMN "access_token_expires_at",
DROP COLUMN "access_token_revoked_at";
