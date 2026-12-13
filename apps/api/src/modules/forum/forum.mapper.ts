import { Prisma } from "../../generated/prisma/client.js";
import { ForumPostWithRelations } from "../../core/learning/learning.shared.js";
import type { ForumPost, ForumTopic } from "../../shared/types/learning.types.js";
import type { LearningServiceContext } from "../../core/learning/learning.context.js";

/** Ánh xạ chủ đề diễn đàn và trạng thái điều phối. */
export function mapTopic(
  serviceContext: LearningServiceContext,
  row: Prisma.ForumTopicGetPayload<Record<string, never>>,
): ForumTopic {
  return {
    id: row.id,
    classId: row.classId,
    title: row.title,
    body: row.body,
    authorId: row.authorId,
    tags: serviceContext.toStringArray(row.tags),
    isPinned: row.isPinned,
    isLocked: row.isLocked,
    status: row.status === "PUBLISHED" ? "VISIBLE" : "HIDDEN",
    createdAt: row.createdAt.toISOString(),
  };
}

/** Ánh xạ bài viết, mentions và tệp đính kèm nếu relation đã được include. */
export function mapPost(
  row:
    | Prisma.ForumPostGetPayload<Record<string, never>>
    | ForumPostWithRelations,
): ForumPost {
  return {
    id: row.id,
    topicId: row.topicId,
    authorId: row.authorId,
    body: row.status === "PUBLISHED" ? row.body : "[Nội dung đã bị ẩn]",
    parentId: row.parentId ?? undefined,
    status: row.status === "PUBLISHED" ? "VISIBLE" : "HIDDEN",
    attachmentIds:
      row.status === "PUBLISHED" && "attachments" in row
        ? row.attachments.map((item) => item.materialId)
        : [],
    mentionedUserIds:
      row.status === "PUBLISHED" && "mentions" in row
        ? row.mentions.map((item) => item.mentionedUserId)
        : [],
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString(),
    deletedAt: row.deletedAt?.toISOString(),
    editCount: Array.isArray(row.editHistory) ? row.editHistory.length : 0,
  };
}
