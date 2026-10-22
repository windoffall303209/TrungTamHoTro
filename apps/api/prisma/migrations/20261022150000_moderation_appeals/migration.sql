-- Tác giả nội dung bị báo cáo: để người bị xử lý xem hồ sơ và kháng nghị.
ALTER TABLE "content_reports" ADD COLUMN "target_author_id" VARCHAR(191);

UPDATE "content_reports" AS r SET "target_author_id" = p."author_id"
FROM "forum_posts" AS p
WHERE r."target_type" = 'POST' AND r."target_id" = p."id";

UPDATE "content_reports" AS r SET "target_author_id" = t."author_id"
FROM "forum_topics" AS t
WHERE r."target_type" = 'TOPIC' AND r."target_id" = t."id";

CREATE INDEX "content_reports_target_author_id_created_at_idx" ON "content_reports"("target_author_id", "created_at");

-- Kháng nghị tin nhắn bị quản lý thu hồi và kết luận của quản lý.
ALTER TABLE "chat_message_reports"
  ADD COLUMN "appeal_reason" VARCHAR(1000),
  ADD COLUMN "appealed_at" TIMESTAMP(3),
  ADD COLUMN "appeal_resolution" VARCHAR(1000),
  ADD COLUMN "appeal_resolved_by_id" VARCHAR(191),
  ADD COLUMN "appeal_resolved_at" TIMESTAMP(3);
