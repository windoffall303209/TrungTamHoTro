-- Gỡ toàn bộ trigger đồng bộ hội thoại lớp/nhóm và chuyển chat về duy nhất hội thoại riêng 1-1 (DIRECT).
DROP TRIGGER IF EXISTS class_chat_role_changed ON user_roles;
DROP TRIGGER IF EXISTS class_chat_created ON chat_conversations;
DROP TRIGGER IF EXISTS class_chat_lock_creation ON chat_conversations;
DROP TRIGGER IF EXISTS class_chat_instructor_changed ON class_instructors;
DROP TRIGGER IF EXISTS class_chat_enrollment_changed ON class_enrollments;

DROP FUNCTION IF EXISTS wind_class_chat_role_changed();
DROP FUNCTION IF EXISTS wind_class_chat_created();
DROP FUNCTION IF EXISTS wind_class_chat_lock_creation();
DROP FUNCTION IF EXISTS wind_class_chat_source_changed();
DROP FUNCTION IF EXISTS wind_refresh_class_chat_member(text, text);

DELETE FROM "chat_conversations" WHERE "type" = 'CLASS';

ALTER TABLE "chat_conversations" DROP CONSTRAINT IF EXISTS "chat_conversations_class_id_fkey";
DROP INDEX IF EXISTS "chat_conversations_class_id_key";
ALTER TABLE "chat_conversations" DROP COLUMN IF EXISTS "class_id";

ALTER TYPE "ChatConversationType" RENAME TO "ChatConversationType_old";
CREATE TYPE "ChatConversationType" AS ENUM ('DIRECT');
ALTER TABLE "chat_conversations" ALTER COLUMN "type" DROP DEFAULT;
ALTER TABLE "chat_conversations" ALTER COLUMN "type" TYPE "ChatConversationType" USING ("type"::text::"ChatConversationType");
ALTER TABLE "chat_conversations" ALTER COLUMN "type" SET DEFAULT 'DIRECT';
DROP TYPE "ChatConversationType_old";
