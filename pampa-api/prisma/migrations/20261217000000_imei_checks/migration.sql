-- Stolen/blacklist IMEI checks against an external provider.

-- CreateTable
CREATE TABLE "imei_check" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "imei" VARCHAR(15) NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "service_id" INTEGER NOT NULL,
    "status" VARCHAR(12) NOT NULL,
    "icloud_lock" BOOLEAN,
    "model_name" VARCHAR(150),
    "charged_from" VARCHAR(10),
    "raw" JSONB,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_imei_check" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_imei_check_company_imei" ON "imei_check"("company_id", "imei", "created_at");

-- CreateIndex
CREATE INDEX "idx_imei_check_company_created" ON "imei_check"("company_id", "created_at");

-- AddForeignKey
ALTER TABLE "imei_check" ADD CONSTRAINT "fk_imei_check_company" FOREIGN KEY ("company_id") REFERENCES "company"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- CreateTable
CREATE TABLE "company_imei_quota" (
    "company_id" UUID NOT NULL,
    "monthly_included" INTEGER NOT NULL DEFAULT 0,
    "used_period" INTEGER NOT NULL DEFAULT 0,
    "extra_balance" INTEGER NOT NULL DEFAULT 0,
    "period_start" TIMESTAMPTZ(6) NOT NULL,
    "period_end" TIMESTAMPTZ(6) NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_company_imei_quota" PRIMARY KEY ("company_id")
);

-- CreateTable
CREATE TABLE "imei_pack" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" VARCHAR(200),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_imei_pack" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_imei_pack_company_created" ON "imei_pack"("company_id", "created_at");

-- AddForeignKey
ALTER TABLE "company_imei_quota" ADD CONSTRAINT "fk_company_imei_quota_company" FOREIGN KEY ("company_id") REFERENCES "company"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "imei_pack" ADD CONSTRAINT "fk_imei_pack_company" FOREIGN KEY ("company_id") REFERENCES "company"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
