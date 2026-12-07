-- Mở rộng các cột trên bảng ai_document_answers sẵn có (+0 bảng mới) để lưu cả cây câu hỏi mẫu đa lượt dùng chung lẫn lịch sử hội thoại tài liệu.

ALTER TABLE "ai_document_answers"
  ADD COLUMN "entry_kind" VARCHAR(24) NOT NULL DEFAULT 'DIRECT_ANSWER',
  ADD COLUMN "parent_answer_id" VARCHAR(191),
  ADD COLUMN "preset_key" VARCHAR(191),
  ADD COLUMN "follow_up_presets" JSONB,
  ADD COLUMN "from_cache" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "ai_document_answers_preset_lookup_idx"
  ON "ai_document_answers"("entry_kind", "material_id", "source_version", "preset_key", "language");
