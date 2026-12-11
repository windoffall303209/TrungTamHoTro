-- DB-001: Đồng bộ khóa ngoại audit_logs.actor_id với trigger bất biến audit_logs_append_only (ON DELETE RESTRICT).
ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_actor_id_fkey";
ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_actor_id_fkey"
  FOREIGN KEY ("actor_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- DB-002: Thay thế chủ sở hữu giả '__MATERIAL_PRESET_CACHE__' bằng cờ is_shared_preset + owner_id NULL,
-- dọn bản ghi mồ côi trước khi gắn khóa ngoại chuẩn tới users và materials (không thay đổi số lượng bảng).
ALTER TABLE "ai_document_answers"
  ADD COLUMN IF NOT EXISTS "is_shared_preset" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ai_document_answers"
  ALTER COLUMN "owner_id" DROP NOT NULL;

UPDATE "ai_document_answers"
SET "owner_id" = NULL, "is_shared_preset" = true
WHERE "owner_id" = '__MATERIAL_PRESET_CACHE__' OR "entry_kind" = 'PRESET_CACHE';

DELETE FROM "ai_document_answers" a
WHERE a."owner_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = a."owner_id");

DELETE FROM "ai_document_answers" a
WHERE a."material_id" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "materials" m WHERE m."id" = a."material_id");

DELETE FROM "ai_generation_requests" r
WHERE NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = r."owner_id");

DELETE FROM "ai_generation_bindings" b
WHERE NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = b."owner_id");

ALTER TABLE "ai_document_answers" DROP CONSTRAINT IF EXISTS "ai_document_answers_owner_id_fkey";
ALTER TABLE "ai_document_answers"
  ADD CONSTRAINT "ai_document_answers_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ai_document_answers" DROP CONSTRAINT IF EXISTS "ai_document_answers_material_id_fkey";
ALTER TABLE "ai_document_answers"
  ADD CONSTRAINT "ai_document_answers_material_id_fkey"
  FOREIGN KEY ("material_id") REFERENCES "materials"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ai_generation_requests" DROP CONSTRAINT IF EXISTS "ai_generation_requests_owner_id_fkey";
ALTER TABLE "ai_generation_requests"
  ADD CONSTRAINT "ai_generation_requests_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ai_generation_bindings" DROP CONSTRAINT IF EXISTS "ai_generation_bindings_owner_id_fkey";
ALTER TABLE "ai_generation_bindings"
  ADD CONSTRAINT "ai_generation_bindings_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "ai_document_answers_material_id_idx" ON "ai_document_answers"("material_id");

-- DB-003: Bổ sung 7 chỉ mục dẫn đầu cho khóa ngoại còn thiếu và gỡ 1 chỉ mục trùng thừa trên support_tickets.
CREATE INDEX IF NOT EXISTS "assignments_closed_by_id_idx" ON "assignments"("closed_by_id");
CREATE INDEX IF NOT EXISTS "class_instructors_assigned_by_idx" ON "class_instructors"("assigned_by");
CREATE INDEX IF NOT EXISTS "exam_attempt_tutor_turns_question_id_idx" ON "exam_attempt_tutor_turns"("question_id");
CREATE INDEX IF NOT EXISTS "regrade_requests_resolved_by_id_idx" ON "regrade_requests"("resolved_by_id");
CREATE INDEX IF NOT EXISTS "class_feed_comments_author_id_idx" ON "class_feed_comments"("author_id");
CREATE INDEX IF NOT EXISTS "class_feed_comments_reply_to_user_id_idx" ON "class_feed_comments"("reply_to_user_id");
CREATE INDEX IF NOT EXISTS "class_feed_post_edit_histories_editor_id_idx" ON "class_feed_post_edit_histories"("editor_id");

DROP INDEX IF EXISTS "support_tickets_reporter_id_idx";
