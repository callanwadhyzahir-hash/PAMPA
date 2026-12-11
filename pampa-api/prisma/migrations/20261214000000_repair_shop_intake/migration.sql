-- AlterTable
ALTER TABLE "repair_order" ADD COLUMN     "approval_decided_at" TIMESTAMPTZ(6),
ADD COLUMN     "approval_status" VARCHAR(10),
ADD COLUMN     "deposit_amount" DECIMAL(15,2),
ADD COLUMN     "deposit_sale_id" UUID,
ADD COLUMN     "device_brand" VARCHAR(40),
ADD COLUMN     "lock_code" VARCHAR(60),
ADD COLUMN     "lock_type" VARCHAR(10) NOT NULL DEFAULT 'NONE',
ADD COLUMN     "priority" VARCHAR(10) NOT NULL DEFAULT 'NORMAL';

-- AddForeignKey
ALTER TABLE "repair_order" ADD CONSTRAINT "fk_repair_order_deposit_sale_company" FOREIGN KEY ("deposit_sale_id", "company_id") REFERENCES "sale"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Android repair shops become their own business vertical.
ALTER TABLE "company" DROP CONSTRAINT "chk_company_business_vertical";
ALTER TABLE "company" ADD CONSTRAINT "chk_company_business_vertical" CHECK ("business_vertical" IN ('GENERAL', 'APPLE', 'ANDROID'));

-- Allowed values of the new intake fields.
ALTER TABLE "repair_order" ADD CONSTRAINT "ck_repair_order_lock_type" CHECK ("lock_type" IN ('NONE', 'PIN', 'PASSWORD', 'PATTERN'));
ALTER TABLE "repair_order" ADD CONSTRAINT "ck_repair_order_priority" CHECK ("priority" IN ('NORMAL', 'URGENT'));
ALTER TABLE "repair_order" ADD CONSTRAINT "ck_repair_order_approval_status" CHECK ("approval_status" IS NULL OR "approval_status" IN ('PENDING', 'APPROVED', 'REJECTED'));
ALTER TABLE "repair_order" ADD CONSTRAINT "ck_repair_order_deposit_amount" CHECK ("deposit_amount" IS NULL OR "deposit_amount" > 0);
