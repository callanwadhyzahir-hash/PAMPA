-- Merchandise intake (ingreso de mercadería) with suppliers.

-- CreateTable
CREATE TABLE "supplier" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(40),
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_supplier" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_receipt" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "supplier_id" UUID,
    "document_number" VARCHAR(60),
    "notes" TEXT,
    "status" VARCHAR(10) NOT NULL DEFAULT 'ACTIVE',
    "total_cost" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "attachment_url" VARCHAR(500),
    "attachment_pathname" VARCHAR(500),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voided_at" TIMESTAMPTZ(6),
    "voided_by" UUID,
    "void_reason" TEXT,

    CONSTRAINT "pk_stock_receipt" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_receipt_item" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "stock_receipt_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "variant_id" UUID,
    "product_name" VARCHAR(200) NOT NULL,
    "quantity" DECIMAL(15,3) NOT NULL,
    "unit_cost" DECIMAL(15,2),

    CONSTRAINT "pk_stock_receipt_item" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_supplier_company_name" ON "supplier"("company_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "uq_supplier_id_company" ON "supplier"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_stock_receipt_company_created" ON "stock_receipt"("company_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_stock_receipt_company_code" ON "stock_receipt"("company_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "uq_stock_receipt_id_company" ON "stock_receipt"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_stock_receipt_item_receipt" ON "stock_receipt_item"("stock_receipt_id");

-- AddForeignKey
ALTER TABLE "supplier" ADD CONSTRAINT "fk_supplier_company" FOREIGN KEY ("company_id") REFERENCES "company"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stock_receipt" ADD CONSTRAINT "fk_stock_receipt_warehouse_company" FOREIGN KEY ("warehouse_id", "company_id") REFERENCES "warehouse"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stock_receipt" ADD CONSTRAINT "fk_stock_receipt_supplier_company" FOREIGN KEY ("supplier_id", "company_id") REFERENCES "supplier"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stock_receipt" ADD CONSTRAINT "fk_stock_receipt_created_by" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stock_receipt" ADD CONSTRAINT "fk_stock_receipt_voided_by" FOREIGN KEY ("voided_by") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stock_receipt_item" ADD CONSTRAINT "fk_stock_receipt_item_receipt_company" FOREIGN KEY ("stock_receipt_id", "company_id") REFERENCES "stock_receipt"("id", "company_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stock_receipt_item" ADD CONSTRAINT "fk_stock_receipt_item_product_company" FOREIGN KEY ("product_id", "company_id") REFERENCES "product"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stock_receipt_item" ADD CONSTRAINT "fk_stock_receipt_item_variant_company" FOREIGN KEY ("variant_id", "company_id") REFERENCES "product_variant"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Allowed values.
ALTER TABLE "stock_receipt" ADD CONSTRAINT "ck_stock_receipt_status" CHECK ("status" IN ('ACTIVE', 'VOIDED'));
ALTER TABLE "stock_receipt" ADD CONSTRAINT "ck_stock_receipt_total_cost" CHECK ("total_cost" >= 0);
ALTER TABLE "stock_receipt_item" ADD CONSTRAINT "ck_stock_receipt_item_quantity" CHECK ("quantity" > 0);
ALTER TABLE "stock_receipt_item" ADD CONSTRAINT "ck_stock_receipt_item_unit_cost" CHECK ("unit_cost" IS NULL OR "unit_cost" >= 0);
