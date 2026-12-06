-- Automatic warranty certificates for devices sold by Apple-vertical shops.

-- Per-company defaults: days per device condition + the terms printed on the certificate.
ALTER TABLE "company" ADD COLUMN "warranty_settings" JSONB;

-- A device's own warranty is now optional: NULL means "use the company default for its condition".
ALTER TABLE "device" ALTER COLUMN "warranty_days" DROP NOT NULL;
ALTER TABLE "device" ALTER COLUMN "warranty_days" DROP DEFAULT;

-- Per-sale override chosen at the point of sale (device lines only).
ALTER TABLE "sale_item" ADD COLUMN "warranty_days" INTEGER;
ALTER TABLE "sale_item" ADD CONSTRAINT "ck_sale_item_warranty_days"
  CHECK ("warranty_days" IS NULL OR "warranty_days" BETWEEN 0 AND 3650);

CREATE TABLE "device_warranty" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "warranty_number" BIGSERIAL NOT NULL,
  "device_id" UUID NOT NULL,
  "sale_id" UUID NOT NULL,
  "client_id" UUID,
  "customer_name" VARCHAR(150) NOT NULL,
  "customer_document" VARCHAR(30),
  "customer_phone" VARCHAR(50),
  "customer_email" VARCHAR(255),
  "device_description" VARCHAR(200) NOT NULL,
  "imei" VARCHAR(20),
  "serial_number" VARCHAR(50),
  "condition" VARCHAR(20) NOT NULL,
  "grade" VARCHAR(3),
  "battery_health" INTEGER,
  "days" INTEGER NOT NULL,
  "starts_at" TIMESTAMPTZ(6) NOT NULL,
  "ends_at" TIMESTAMPTZ(6) NOT NULL,
  "terms" TEXT NOT NULL,
  "public_token" VARCHAR(64) NOT NULL,
  "status" VARCHAR(10) NOT NULL DEFAULT 'ACTIVE',
  "voided_at" TIMESTAMPTZ(6),
  "void_reason" VARCHAR(255),
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "pk_device_warranty" PRIMARY KEY ("id"),
  CONSTRAINT "uq_device_warranty_id_company" UNIQUE ("id", "company_id"),
  CONSTRAINT "uq_device_warranty_public_token" UNIQUE ("public_token"),
  CONSTRAINT "uq_device_warranty_sale_device" UNIQUE ("sale_id", "device_id"),
  CONSTRAINT "fk_device_warranty_company" FOREIGN KEY ("company_id") REFERENCES "company"("id"),
  CONSTRAINT "fk_device_warranty_device_company" FOREIGN KEY ("device_id", "company_id") REFERENCES "device"("id", "company_id"),
  CONSTRAINT "fk_device_warranty_sale_company" FOREIGN KEY ("sale_id", "company_id") REFERENCES "sale"("id", "company_id"),
  CONSTRAINT "fk_device_warranty_client_company" FOREIGN KEY ("client_id", "company_id") REFERENCES "client"("id", "company_id"),
  CONSTRAINT "ck_device_warranty_status" CHECK ("status" IN ('ACTIVE', 'VOID')),
  CONSTRAINT "ck_device_warranty_days" CHECK ("days" BETWEEN 1 AND 3650),
  CONSTRAINT "ck_device_warranty_dates" CHECK ("ends_at" > "starts_at")
);
CREATE INDEX "idx_device_warranty_company_ends" ON "device_warranty"("company_id", "ends_at");
CREATE INDEX "idx_device_warranty_company_imei" ON "device_warranty"("company_id", "imei");
CREATE INDEX "idx_device_warranty_device" ON "device_warranty"("device_id");
