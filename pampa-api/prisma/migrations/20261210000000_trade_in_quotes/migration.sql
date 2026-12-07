-- Online trade-in ("plan canje") quotes in the public store.
-- Seller pricing: buy price per model/capacity + condition/battery factors.
ALTER TABLE "catalog" ADD COLUMN "trade_in_settings" JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Quote attached to a web order: buyer answers, value (USD/ARS), rate, expiry.
ALTER TABLE "catalog_order" ADD COLUMN "trade_in" JSONB;
