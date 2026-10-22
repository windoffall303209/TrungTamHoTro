-- Tác giả sửa hoặc xóa chủ đề của mình: lưu lúc sửa và xóa mềm để báo cáo cũ vẫn tra được nội dung.
ALTER TABLE "forum_topics"
  ADD COLUMN "edited_at" TIMESTAMP(3),
  ADD COLUMN "deleted_at" TIMESTAMP(3);
