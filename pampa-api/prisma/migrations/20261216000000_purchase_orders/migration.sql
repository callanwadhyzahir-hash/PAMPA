-- Supplier orders (pedidos) and repair part requests.

-- AlterTable
ALTER TABLE "stock_receipt" ADD COLUMN     "purchase_order_id" UUID;

-- CreateTable
CREATE TABLE "purchase_order" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "supplier_id" UUID NOT NULL,
    "warehouse_id" UUID NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),

    CONSTRAINT "pk_purchase_order" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_item" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "product_id" UUID,
    "variant_id" UUID,
    "description" VARCHAR(200) NOT NULL,
    "quantity" DECIMAL(15,3) NOT NULL,
    "received_quantity" DECIMAL(15,3) NOT NULL DEFAULT 0,

    CONSTRAINT "pk_purchase_order_item" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repair_part_request" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "repair_order_id" UUID NOT NULL,
    "product_id" UUID,
    "description" VARCHAR(200) NOT NULL,
    "quantity" DECIMAL(15,3) NOT NULL DEFAULT 1,
    "status" VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    "purchase_order_item_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "arrived_at" TIMESTAMPTZ(6),

    CONSTRAINT "pk_repair_part_request" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_purchase_order_company_status" ON "purchase_order"("company_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_purchase_order_company_code" ON "purchase_order"("company_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "uq_purchase_order_id_company" ON "purchase_order"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_purchase_order_item_order" ON "purchase_order_item"("purchase_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_purchase_order_item_id_company" ON "purchase_order_item"("id", "company_id");

-- CreateIndex
CREATE INDEX "idx_repair_part_request_company_status" ON "repair_part_request"("company_id", "status");

-- CreateIndex
CREATE INDEX "idx_repair_part_request_order" ON "repair_part_request"("repair_order_id");

-- AddForeignKey
ALTER TABLE "stock_receipt" ADD CONSTRAINT "fk_stock_receipt_purchase_order_company" FOREIGN KEY ("purchase_order_id", "company_id") REFERENCES "purchase_order"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "fk_purchase_order_company" FOREIGN KEY ("company_id") REFERENCES "company"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "fk_purchase_order_supplier_company" FOREIGN KEY ("supplier_id", "company_id") REFERENCES "supplier"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "fk_purchase_order_warehouse_company" FOREIGN KEY ("warehouse_id", "company_id") REFERENCES "warehouse"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "fk_purchase_order_created_by" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "purchase_order_item" ADD CONSTRAINT "fk_purchase_order_item_order_company" FOREIGN KEY ("purchase_order_id", "company_id") REFERENCES "purchase_order"("id", "company_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "purchase_order_item" ADD CONSTRAINT "fk_purchase_order_item_product_company" FOREIGN KEY ("product_id", "company_id") REFERENCES "product"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "purchase_order_item" ADD CONSTRAINT "fk_purchase_order_item_variant_company" FOREIGN KEY ("variant_id", "company_id") REFERENCES "product_variant"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "repair_part_request" ADD CONSTRAINT "fk_repair_part_request_order_company" FOREIGN KEY ("repair_order_id", "company_id") REFERENCES "repair_order"("id", "company_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "repair_part_request" ADD CONSTRAINT "fk_repair_part_request_product_company" FOREIGN KEY ("product_id", "company_id") REFERENCES "product"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "repair_part_request" ADD CONSTRAINT "fk_repair_part_request_item_company" FOREIGN KEY ("purchase_order_item_id", "company_id") REFERENCES "purchase_order_item"("id", "company_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "repair_part_request" ADD CONSTRAINT "fk_repair_part_request_created_by" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Allowed values.
ALTER TABLE "purchase_order" ADD CONSTRAINT "ck_purchase_order_status" CHECK ("status" IN ('OPEN', 'PARTIAL', 'RECEIVED', 'CANCELLED'));
ALTER TABLE "purchase_order_item" ADD CONSTRAINT "ck_purchase_order_item_quantity" CHECK ("quantity" > 0 AND "received_quantity" >= 0);
ALTER TABLE "repair_part_request" ADD CONSTRAINT "ck_repair_part_request_status" CHECK ("status" IN ('PENDING', 'ORDERED', 'ARRIVED', 'CANCELLED'));
ALTER TABLE "repair_part_request" ADD CONSTRAINT "ck_repair_part_request_quantity" CHECK ("quantity" > 0);
