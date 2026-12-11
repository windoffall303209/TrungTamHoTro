-- Mở rộng bảng cache câu hỏi mẫu và bảng lịch sử lượt hỏi gia sư AI để lưu cây gợi ý nối tiếp đa lượt theo ngữ cảnh.

ALTER TABLE "ai_tutor_preset_caches"
  ALTER COLUMN "preset_key" TYPE VARCHAR(191),
  ADD COLUMN "parent_cache_id" VARCHAR(191),
  ADD COLUMN "prompt_text" TEXT,
  ADD COLUMN "follow_up_presets" JSONB;

ALTER TABLE "exam_attempt_tutor_turns"
  ALTER COLUMN "preset_key" TYPE VARCHAR(191),
  ADD COLUMN "follow_up_presets" JSONB;

CREATE INDEX "ai_tutor_preset_caches_parent_cache_id_idx" ON "ai_tutor_preset_caches"("parent_cache_id");
