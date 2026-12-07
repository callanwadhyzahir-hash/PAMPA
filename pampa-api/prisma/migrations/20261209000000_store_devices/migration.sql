-- Online store: publish IMEI devices.
-- Store-wide switch: list every in-stock device in the public catalog.
ALTER TABLE "catalog" ADD COLUMN "show_devices" BOOLEAN NOT NULL DEFAULT false;

-- Per-unit opt-out (e.g. a unit promised to a walk-in customer).
ALTER TABLE "device" ADD COLUMN "hidden_from_store" BOOLEAN NOT NULL DEFAULT false;

-- The exact unit reserved by a web order line (one line per unit).
ALTER TABLE "catalog_order_item" ADD COLUMN "device_id" UUID;
ALTER TABLE "catalog_order_item"
  ADD CONSTRAINT "fk_catalog_order_item_device_company"
  FOREIGN KEY ("device_id", "company_id") REFERENCES "device"("id", "company_id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;
CREATE INDEX "idx_catalog_order_item_device" ON "catalog_order_item"("device_id");
