-- AlterTable
ALTER TABLE "agent" ADD COLUMN     "kind" VARCHAR(10) NOT NULL DEFAULT 'SALES',
ADD COLUMN     "whatsapp_access_token_enc" TEXT,
ADD COLUMN     "whatsapp_app_secret_enc" TEXT,
ADD COLUMN     "whatsapp_waba_id" VARCHAR(40);

-- AlterTable
ALTER TABLE "agent_conversation" ADD COLUMN     "bot_paused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "last_user_message_at" TIMESTAMPTZ(6);
