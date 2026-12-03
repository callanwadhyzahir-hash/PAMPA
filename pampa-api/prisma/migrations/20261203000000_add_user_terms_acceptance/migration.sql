-- Record which Terms/Privacy version each user accepted and when.
ALTER TABLE "user" ADD COLUMN "terms_version" VARCHAR(20);
ALTER TABLE "user" ADD COLUMN "terms_accepted_at" TIMESTAMPTZ(6);
