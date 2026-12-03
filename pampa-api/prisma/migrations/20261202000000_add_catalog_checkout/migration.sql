-- Public catalog checkout: payment + shipping settings per catalog, and
-- delivery/payment/fulfillment lifecycle per catalog order.

-- AlterTable
ALTER TABLE "catalog" ADD COLUMN     "payment_settings" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "shipping_settings" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "min_order_amount" DECIMAL(15,2),
ADD COLUMN     "mp_access_token_enc" TEXT,
ADD COLUMN     "mp_public_key" VARCHAR(100),
ADD COLUMN     "mp_user_id" VARCHAR(30),
ADD COLUMN     "mp_connected_at" TIMESTAMPTZ(6),
ADD COLUMN     "envia_api_key_enc" TEXT;

-- AlterTable
ALTER TABLE "catalog_order" ADD COLUMN     "public_token" VARCHAR(64),
ADD COLUMN     "customer_document" VARCHAR(20),
ADD COLUMN     "delivery_method" VARCHAR(20) NOT NULL DEFAULT 'PICKUP',
ADD COLUMN     "shipping_label" VARCHAR(150),
ADD COLUMN     "shipping_cost" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "discount_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "shipping_service" VARCHAR(60),
ADD COLUMN     "label_url" VARCHAR(500),
ADD COLUMN     "shipping_address" JSONB,
ADD COLUMN     "payment_method" VARCHAR(20) NOT NULL DEFAULT 'TO_AGREE',
ADD COLUMN     "payment_status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "mp_preference_id" VARCHAR(100),
ADD COLUMN     "mp_payment_id" VARCHAR(40),
ADD COLUMN     "paid_at" TIMESTAMPTZ(6),
ADD COLUMN     "fulfillment_status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "shipping_carrier" VARCHAR(60),
ADD COLUMN     "tracking_number" VARCHAR(100),
ADD COLUMN     "tracking_url" VARCHAR(500),
ADD COLUMN     "shipped_at" TIMESTAMPTZ(6),
ADD COLUMN     "delivered_at" TIMESTAMPTZ(6);

-- CreateIndex
CREATE UNIQUE INDEX "uq_catalog_order_public_token" ON "catalog_order"("public_token");
