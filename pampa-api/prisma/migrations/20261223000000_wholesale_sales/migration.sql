-- Wholesale sales are usually handed over first and paid later.
ALTER TABLE "sale" ADD COLUMN "is_wholesale" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "idx_sale_company_wholesale_date" ON "sale"("company_id", "is_wholesale", "sale_date");
