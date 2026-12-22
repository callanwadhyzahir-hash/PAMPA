-- Price agreed by hand at the point of sale: confirming keeps it instead of
-- reading the product's current price again.
ALTER TABLE "sale_item" ADD COLUMN "manual_price" BOOLEAN NOT NULL DEFAULT false;
