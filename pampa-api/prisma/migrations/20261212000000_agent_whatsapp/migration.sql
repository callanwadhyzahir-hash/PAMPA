-- AlterTable
ALTER TABLE "agent" ADD COLUMN     "whatsapp_phone_number_id" VARCHAR(40);

-- AlterTable
ALTER TABLE "agent_message" ADD COLUMN     "external_id" VARCHAR(160);

-- CreateIndex
CREATE UNIQUE INDEX "uq_agent_whatsapp_phone_number" ON "agent"("whatsapp_phone_number_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agent_message_external" ON "agent_message"("external_id");

