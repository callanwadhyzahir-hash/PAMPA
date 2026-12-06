-- Apple / iPhone vertical: serialized devices (IMEI), USD exchange rates,
-- trade-ins as a payment method and technical service (repair) orders.

-- USD -> ARS rate history per company; the latest row is the current rate.
CREATE TABLE "exchange_rate" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
  "rate" DECIMAL(15,2) NOT NULL,
  "source" VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "pk_exchange_rate" PRIMARY KEY ("id"),
  CONSTRAINT "fk_exchange_rate_company" FOREIGN KEY ("company_id") REFERENCES "company"("id"),
  CONSTRAINT "fk_exchange_rate_user_company" FOREIGN KEY ("created_by", "company_id") REFERENCES "user"("id", "company_id"),
  CONSTRAINT "ck_exchange_rate_positive" CHECK ("rate" > 0)
);
CREATE INDEX "idx_exchange_rate_company_created" ON "exchange_rate"("company_id", "created_at" DESC);

-- One row per physical unit (iPhone, iPad, Mac, Watch...).
CREATE TABLE "device" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "warehouse_id" UUID,
  "imei" VARCHAR(20),
  "serial_number" VARCHAR(40),
  "model" VARCHAR(100) NOT NULL,
  "capacity" VARCHAR(20),
  "color" VARCHAR(40),
  "condition" VARCHAR(20) NOT NULL DEFAULT 'NEW_SEALED',
  "grade" VARCHAR(5),
  "battery_health" INTEGER,
  "cost_usd" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "price_usd" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "wholesale_price_usd" DECIMAL(15,2),
  "status" VARCHAR(20) NOT NULL DEFAULT 'IN_STOCK',
  "origin" VARCHAR(20) NOT NULL DEFAULT 'PURCHASE',
  "supplier" VARCHAR(150),
  "notes" TEXT,
  "warranty_days" INTEGER NOT NULL DEFAULT 90,
  "sale_id" UUID,
  "sold_at" TIMESTAMPTZ(6),
  "sold_price_usd" DECIMAL(15,2),
  "sold_rate" DECIMAL(15,2),
  "warranty_until" TIMESTAMPTZ(6),
  "trade_in_payment_id" UUID,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "pk_device" PRIMARY KEY ("id"),
  CONSTRAINT "uq_device_id_company" UNIQUE ("id", "company_id"),
  CONSTRAINT "fk_device_company" FOREIGN KEY ("company_id") REFERENCES "company"("id"),
  CONSTRAINT "fk_device_warehouse_company" FOREIGN KEY ("warehouse_id", "company_id") REFERENCES "warehouse"("id", "company_id"),
  CONSTRAINT "fk_device_sale_company" FOREIGN KEY ("sale_id", "company_id") REFERENCES "sale"("id", "company_id"),
  CONSTRAINT "fk_device_trade_in_payment" FOREIGN KEY ("trade_in_payment_id") REFERENCES "payment"("id"),
  CONSTRAINT "ck_device_condition" CHECK ("condition" IN ('NEW_SEALED', 'NEW_OPEN', 'USED', 'REFURBISHED')),
  CONSTRAINT "ck_device_grade" CHECK ("grade" IS NULL OR "grade" IN ('A+', 'A', 'B', 'C')),
  CONSTRAINT "ck_device_battery" CHECK ("battery_health" IS NULL OR "battery_health" BETWEEN 0 AND 100),
  CONSTRAINT "ck_device_status" CHECK ("status" IN ('IN_STOCK', 'RESERVED', 'SOLD', 'IN_REPAIR', 'RETURNED')),
  CONSTRAINT "ck_device_origin" CHECK ("origin" IN ('PURCHASE', 'TRADE_IN', 'CONSIGNMENT')),
  CONSTRAINT "ck_device_amounts" CHECK ("cost_usd" >= 0 AND "price_usd" >= 0 AND ("wholesale_price_usd" IS NULL OR "wholesale_price_usd" >= 0)),
  CONSTRAINT "ck_device_warranty_days" CHECK ("warranty_days" BETWEEN 0 AND 3650)
);
CREATE INDEX "idx_device_company_status" ON "device"("company_id", "status");
CREATE INDEX "idx_device_company_imei" ON "device"("company_id", "imei");
CREATE INDEX "idx_device_company_serial" ON "device"("company_id", "serial_number");
-- The same IMEI may come back later (e.g. a sold phone traded in again),
-- but it can only be "on hand" once.
CREATE UNIQUE INDEX "uq_device_company_imei_on_hand" ON "device"("company_id", "imei")
  WHERE "imei" IS NOT NULL AND "status" IN ('IN_STOCK', 'RESERVED', 'IN_REPAIR');

CREATE TABLE "device_event" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "device_id" UUID NOT NULL,
  "event_type" VARCHAR(30) NOT NULL,
  "description" TEXT NOT NULL,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "pk_device_event" PRIMARY KEY ("id"),
  CONSTRAINT "fk_device_event_device_company" FOREIGN KEY ("device_id", "company_id") REFERENCES "device"("id", "company_id") ON DELETE CASCADE
);
CREATE INDEX "idx_device_event_device" ON "device_event"("device_id", "created_at");

-- Sale lines can point to the exact unit sold.
ALTER TABLE "sale_item" ADD COLUMN "device_id" UUID;
ALTER TABLE "sale_item" ADD CONSTRAINT "fk_sale_item_device_company"
  FOREIGN KEY ("device_id", "company_id") REFERENCES "device"("id", "company_id");
CREATE INDEX "idx_sale_item_device" ON "sale_item"("device_id");

-- Trade-in ("plan canje") as a payment method.
ALTER TABLE "payment_item" DROP CONSTRAINT "ck_payment_item_method";
ALTER TABLE "payment_item" ADD CONSTRAINT "ck_payment_item_method" CHECK ("payment_method" IN (
  'CASH', 'BANK_TRANSFER', 'DEBIT_CARD', 'CREDIT_CARD', 'MERCADO_PAGO_MANUAL', 'OTHER', 'TRADE_IN'
));

-- Technical service.
CREATE TABLE "repair_order" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "order_number" BIGSERIAL NOT NULL,
  "branch_id" UUID,
  "warehouse_id" UUID,
  "client_id" UUID,
  "customer_name" VARCHAR(150) NOT NULL,
  "customer_phone" VARCHAR(50),
  "customer_email" VARCHAR(255),
  "device_id" UUID,
  "device_model" VARCHAR(100) NOT NULL,
  "imei" VARCHAR(20),
  "device_color" VARCHAR(40),
  "accessories" VARCHAR(255),
  "reported_issue" TEXT NOT NULL,
  "diagnosis" TEXT,
  "intake_checklist" JSONB,
  "status" VARCHAR(25) NOT NULL DEFAULT 'RECEIVED',
  "technician_name" VARCHAR(100),
  "estimate_amount" DECIMAL(15,2),
  "final_amount" DECIMAL(15,2),
  "is_warranty" BOOLEAN NOT NULL DEFAULT false,
  "warranty_days" INTEGER NOT NULL DEFAULT 90,
  "promised_at" TIMESTAMPTZ(6),
  "tracking_token" VARCHAR(64) NOT NULL,
  "sale_id" UUID,
  "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "ready_at" TIMESTAMPTZ(6),
  "delivered_at" TIMESTAMPTZ(6),
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "pk_repair_order" PRIMARY KEY ("id"),
  CONSTRAINT "uq_repair_order_id_company" UNIQUE ("id", "company_id"),
  CONSTRAINT "uq_repair_order_tracking_token" UNIQUE ("tracking_token"),
  CONSTRAINT "fk_repair_order_company" FOREIGN KEY ("company_id") REFERENCES "company"("id"),
  CONSTRAINT "fk_repair_order_branch_company" FOREIGN KEY ("branch_id", "company_id") REFERENCES "branch"("id", "company_id"),
  CONSTRAINT "fk_repair_order_warehouse_company" FOREIGN KEY ("warehouse_id", "company_id") REFERENCES "warehouse"("id", "company_id"),
  CONSTRAINT "fk_repair_order_client_company" FOREIGN KEY ("client_id", "company_id") REFERENCES "client"("id", "company_id"),
  CONSTRAINT "fk_repair_order_device_company" FOREIGN KEY ("device_id", "company_id") REFERENCES "device"("id", "company_id"),
  CONSTRAINT "fk_repair_order_sale_company" FOREIGN KEY ("sale_id", "company_id") REFERENCES "sale"("id", "company_id"),
  CONSTRAINT "ck_repair_order_status" CHECK ("status" IN (
    'RECEIVED', 'DIAGNOSING', 'WAITING_APPROVAL', 'WAITING_PARTS', 'IN_REPAIR', 'READY', 'DELIVERED', 'CANCELLED'
  )),
  CONSTRAINT "ck_repair_order_amounts" CHECK (
    ("estimate_amount" IS NULL OR "estimate_amount" >= 0) AND ("final_amount" IS NULL OR "final_amount" >= 0)
  ),
  CONSTRAINT "ck_repair_order_warranty_days" CHECK ("warranty_days" BETWEEN 0 AND 3650)
);
CREATE INDEX "idx_repair_order_company_status" ON "repair_order"("company_id", "status");
CREATE INDEX "idx_repair_order_company_imei" ON "repair_order"("company_id", "imei");
CREATE INDEX "idx_repair_order_company_created" ON "repair_order"("company_id", "created_at" DESC);

CREATE TABLE "repair_order_event" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "repair_order_id" UUID NOT NULL,
  "status" VARCHAR(25),
  "note" TEXT,
  "visible_to_customer" BOOLEAN NOT NULL DEFAULT true,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "pk_repair_order_event" PRIMARY KEY ("id"),
  CONSTRAINT "fk_repair_order_event_order_company" FOREIGN KEY ("repair_order_id", "company_id") REFERENCES "repair_order"("id", "company_id") ON DELETE CASCADE
);
CREATE INDEX "idx_repair_order_event_order" ON "repair_order_event"("repair_order_id", "created_at");

CREATE TABLE "repair_order_part" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "company_id" UUID NOT NULL,
  "repair_order_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "variant_id" UUID,
  "warehouse_id" UUID NOT NULL,
  "product_name" VARCHAR(200) NOT NULL,
  "quantity" DECIMAL(15,3) NOT NULL,
  "unit_cost" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "pk_repair_order_part" PRIMARY KEY ("id"),
  CONSTRAINT "fk_repair_order_part_order_company" FOREIGN KEY ("repair_order_id", "company_id") REFERENCES "repair_order"("id", "company_id") ON DELETE CASCADE,
  CONSTRAINT "fk_repair_order_part_product_company" FOREIGN KEY ("product_id", "company_id") REFERENCES "product"("id", "company_id"),
  CONSTRAINT "fk_repair_order_part_variant_company" FOREIGN KEY ("variant_id", "company_id") REFERENCES "product_variant"("id", "company_id"),
  CONSTRAINT "fk_repair_order_part_warehouse_company" FOREIGN KEY ("warehouse_id", "company_id") REFERENCES "warehouse"("id", "company_id"),
  CONSTRAINT "ck_repair_order_part_quantity" CHECK ("quantity" > 0),
  CONSTRAINT "ck_repair_order_part_cost" CHECK ("unit_cost" >= 0)
);
CREATE INDEX "idx_repair_order_part_order" ON "repair_order_part"("repair_order_id");
