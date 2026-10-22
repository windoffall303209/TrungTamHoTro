-- Sửa/thu hồi tin nhắn: giữ nội dung gốc để quản lý xử lý báo cáo; updated_at để luồng SSE phát lại tin đã đổi.
ALTER TABLE "chat_messages"
  ADD COLUMN "edited_at" TIMESTAMP(3),
  ADD COLUMN "deleted_at" TIMESTAMP(3),
  ADD COLUMN "deleted_by_id" VARCHAR(191),
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "chat_messages" SET "updated_at" = "created_at";

CREATE INDEX "chat_messages_conversation_id_updated_at_idx" ON "chat_messages"("conversation_id", "updated_at");

-- Thả cảm xúc: mỗi người một lần cho mỗi biểu tượng trên một tin.
CREATE TABLE "chat_message_reactions" (
    "message_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "emoji" VARCHAR(16) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_message_reactions_pkey" PRIMARY KEY ("message_id","user_id","emoji")
);

ALTER TABLE "chat_message_reactions" ADD CONSTRAINT "chat_message_reactions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Xử lý báo cáo tin nhắn: ai xử lý, lúc nào và kết luận.
ALTER TABLE "chat_message_reports"
  ADD COLUMN "resolved_by_id" VARCHAR(191),
  ADD COLUMN "resolved_at" TIMESTAMP(3),
  ADD COLUMN "resolution" VARCHAR(1000);
