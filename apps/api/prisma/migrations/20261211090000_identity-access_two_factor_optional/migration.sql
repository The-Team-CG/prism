-- prism-owner: identity-access
-- prism-kind: schema
-- prism-risk: medium

-- AlterTable: lets a seeded PMCM admin sign in without an authenticator. Only the seed sets it; every other PMCM admin
-- still has to use one.
ALTER TABLE "identity_access"."users" ADD COLUMN "two_factor_optional" BOOLEAN NOT NULL DEFAULT false;
