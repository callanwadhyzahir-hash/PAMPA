-- CreateTable
CREATE TABLE "agent" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "owner_company_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "tone" VARCHAR(1000) NOT NULL DEFAULT '',
    "knowledge" TEXT NOT NULL DEFAULT '',
    "demo_company_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_agent" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_conversation" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "agent_id" UUID NOT NULL,
    "channel" VARCHAR(20) NOT NULL,
    "contact_key" VARCHAR(120) NOT NULL,
    "contact_name" VARCHAR(120),
    "mode" VARCHAR(10) NOT NULL DEFAULT 'SALES',
    "demo_vertical" VARCHAR(30),
    "needs_human" BOOLEAN NOT NULL DEFAULT false,
    "last_message_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_agent_conversation" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_message" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "conversation_id" UUID NOT NULL,
    "role" VARCHAR(12) NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_agent_message" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_lead" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "agent_id" UUID NOT NULL,
    "conversation_id" UUID,
    "name" VARCHAR(120),
    "business_name" VARCHAR(120),
    "vertical" VARCHAR(60),
    "city" VARCHAR(80),
    "phone" VARCHAR(40),
    "email" VARCHAR(160),
    "interest" VARCHAR(1000),
    "status" VARCHAR(12) NOT NULL DEFAULT 'NEW',
    "notes" VARCHAR(2000),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_agent_lead" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_agent_owner_company" ON "agent"("owner_company_id");

-- CreateIndex
CREATE INDEX "idx_agent_conversation_agent_last" ON "agent_conversation"("agent_id", "last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agent_conversation_contact" ON "agent_conversation"("agent_id", "channel", "contact_key");

-- CreateIndex
CREATE INDEX "idx_agent_message_conversation_created" ON "agent_message"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_agent_message_created" ON "agent_message"("created_at");

-- CreateIndex
CREATE INDEX "idx_agent_lead_agent_status" ON "agent_lead"("agent_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agent_lead_conversation" ON "agent_lead"("conversation_id");

-- AddForeignKey
ALTER TABLE "agent" ADD CONSTRAINT "fk_agent_owner_company" FOREIGN KEY ("owner_company_id") REFERENCES "company"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "agent" ADD CONSTRAINT "fk_agent_demo_company" FOREIGN KEY ("demo_company_id") REFERENCES "company"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "agent_conversation" ADD CONSTRAINT "fk_agent_conversation_agent" FOREIGN KEY ("agent_id") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "agent_message" ADD CONSTRAINT "fk_agent_message_conversation" FOREIGN KEY ("conversation_id") REFERENCES "agent_conversation"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "agent_lead" ADD CONSTRAINT "fk_agent_lead_agent" FOREIGN KEY ("agent_id") REFERENCES "agent"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "agent_lead" ADD CONSTRAINT "fk_agent_lead_conversation" FOREIGN KEY ("conversation_id") REFERENCES "agent_conversation"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

