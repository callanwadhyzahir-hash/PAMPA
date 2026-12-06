-- Business vertical chosen at sign-up (drives future UI personalization)
-- and the onboarding answers that go with it.
ALTER TABLE "company" ADD COLUMN "business_vertical" VARCHAR(20) NOT NULL DEFAULT 'GENERAL';
ALTER TABLE "company" ADD CONSTRAINT "chk_company_business_vertical" CHECK ("business_vertical" IN ('GENERAL', 'APPLE'));
ALTER TABLE "company" ADD COLUMN "business_profile" JSONB;
