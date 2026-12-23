-- Wholesale lines: price the buyer is meant to resell at (informative).
ALTER TABLE "sale_item" ADD COLUMN "resale_price" DECIMAL(15,2);
ALTER TABLE "sale_item" ADD CONSTRAINT "ck_sale_item_resale_price_positive"
CHECK ("resale_price" IS NULL OR "resale_price" > 0);
