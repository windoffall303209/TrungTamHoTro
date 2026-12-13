import { Injectable, Optional } from "@nestjs/common";
import type { PaginatedResult } from "../../shared/pagination/pagination.js";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { ForumPost, ForumTopic } from "../../shared/types/learning.types.js";
import * as forum_ops from "./forum.operations.js";

/** Chủ đề và bài viết của diễn đàn. */
@Injectable()
export class ForumService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Liệt kê chủ đề theo lớp truy cập được, ưu tiên chủ đề ghim rồi mới theo cập nhật. */
  async listTopics(role: string, actorId: string): Promise<ForumTopic[]> {
    return await forum_ops.listTopics(this.runtime.context, role, actorId);
  }

  /** Phân trang chủ đề diễn đàn trực tiếp từ DB kèm bộ lọc lớp, ghim, bài của tôi và từ khóa. */
  async listTopicsPage(
    role: string,
    actorId: string,
    filters: forum_ops.ForumTopicPageFilters = {},
  ): Promise<PaginatedResult<ForumTopic>> {
    return await forum_ops.listTopicsPage(this.runtime.context, role, actorId, filters);
  }

  /** Kiểm tra thành viên/chính sách nội dung rồi tạo chủ đề và thông báo thành viên lớp. */
  async createTopic(
    classId: string,
    input: Pick<ForumTopic, "title" | "body" | "tags" | "isPinned">,
    authorId: string,
    authorRole = authorId === "usr-learner" ? "LEARNER" : "INSTRUCTOR",
  ): Promise<ForumTopic> {
    return await forum_ops.createTopic(
      this.runtime.context,
      classId,
      input,
      authorId,
      authorRole,
    );
  }

  /** Ghim hoặc khóa chủ đề và ghi audit người điều phối. */
  async moderateTopic(
    topicId: string,
    input: { isLocked?: boolean; isPinned?: boolean; reason?: string },
    actorId: string,
  ): Promise<ForumTopic> {
    return await forum_ops.moderateTopic(this.runtime.context, topicId, input, actorId);
  }

  /** Kiểm tra quyền lớp rồi trả cây bài viết, ẩn nội dung đã xóa/kiểm duyệt phù hợp. */
  async listPosts(topicId: string, role: string, actorId: string): Promise<ForumPost[]> {
    return await forum_ops.listPosts(this.runtime.context, topicId, role, actorId);
  }

  /** Phân trang bình luận gốc của chủ đề kèm đầy đủ phản hồi thuộc từng gốc đó. */
  async listPostsPage(
    topicId: string,
    role: string,
    actorId: string,
    filters: { page?: number; pageSize?: number } = {},
  ): Promise<forum_ops.ForumPostPageResult> {
    return await forum_ops.listPostsPage(this.runtime.context, topicId, role, actorId, filters);
  }

  /** Validate nội dung, chủ đề chưa khóa, parent/tệp/mention hợp lệ rồi tạo post và thông báo. */
  async createPost(
    topicId: string,
    body: string,
    authorId: string,
    parentId?: string,
    rawAttachmentIds: string[] = [],
    rawMentionedUserIds: string[] = [],
  ): Promise<ForumPost> {
    return await forum_ops.createPost(
      this.runtime.context,
      topicId,
      body,
      authorId,
      parentId,
      rawAttachmentIds,
      rawMentionedUserIds,
    );
  }

  /** Cho đúng tác giả sửa bài chưa bị xóa/ẩn và chạy lại chính sách nội dung. */
  async updatePost(postId: string, body: string, authorId: string): Promise<ForumPost> {
    return await forum_ops.updatePost(this.runtime.context, postId, body, authorId);
  }

  /** Xóa mềm bài viết của tác giả để giữ tính toàn vẹn chuỗi thảo luận. */
  async deletePost(postId: string, authorId: string): Promise<ForumPost> {
    return await forum_ops.deletePost(this.runtime.context, postId, authorId);
  }
}
