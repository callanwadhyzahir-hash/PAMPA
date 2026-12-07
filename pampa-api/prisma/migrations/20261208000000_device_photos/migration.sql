-- Seller photos of a specific unit (IMEI), shown before the catalog image.
-- Array of { id, url, pathname } objects, at most 6 per device.
ALTER TABLE "device" ADD COLUMN "photos" JSONB NOT NULL DEFAULT '[]'::jsonb;
