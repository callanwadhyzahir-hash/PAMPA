-- Extra barcodes for one product (same item sold under several barcodes).

-- CreateTable
CREATE TABLE "product_barcode" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "company_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "barcode" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_product_barcode" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_product_barcode_company_barcode" ON "product_barcode"("company_id", "barcode");

-- CreateIndex
CREATE INDEX "idx_product_barcode_product" ON "product_barcode"("product_id");

-- AddForeignKey
ALTER TABLE "product_barcode" ADD CONSTRAINT "fk_product_barcode_product_company" FOREIGN KEY ("product_id", "company_id") REFERENCES "product"("id", "company_id") ON DELETE CASCADE ON UPDATE NO ACTION;
