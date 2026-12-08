import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
import { id, now, withReason } from "../learning.shared.js";
import type { ForumPost, ForumTopic } from "../learning.types.js";
import type { LearningServiceContext } from "../learning.context.js";
=======
import { Prisma } from "../../../../generated/prisma/client.js";
import {
  paginateArray,
  type PaginatedResult,
} from "../../../../common/pagination.js";
import { id, now } from "../../core/learning.shared.js";
import type { ForumPost, ForumTopic } from "../../core/learning.types.js";
import type { LearningServiceContext } from "../../core/learning.context.js";
import { readWithoutTransaction } from "../../../../database/read-without-transaction.js";

export interface ForumTopicPageFilters {
  classId?: string;
  query?: string;
  pinnedOnly?: boolean;
  mineOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ForumPostPageResult extends PaginatedResult<ForumPost> {
  totalPosts: number;
}

/** Tạo biểu thức Prisma giới hạn chủ đề diễn đàn theo vai trò và quan hệ lớp. */
function buildTopicRoleWhere(
  role: string,
  actorId: string,
): Prisma.ForumTopicWhereInput | undefined {
  if (role === "LEARNER") {
    return {
      status: "PUBLISHED",
      class: { enrollments: { some: { learnerId: actorId, status: "ACTIVE" } } },
    };
  }
  if (role === "INSTRUCTOR") {
    return { class: { instructors: { some: { instructorId: actorId } } } };
  }
  return undefined;
}

/** Kiểm tra chủ đề có thuộc phạm vi lớp của người dùng trong bộ nhớ fallback hay không. */
function canAccessMemoryTopic(
  serviceContext: LearningServiceContext,
  item: ForumTopic,
  role: string,
  actorId: string,
): boolean {
  const classItem = serviceContext.classes.find(
    (candidate) => candidate.id === item.classId,
  );
  if (role === "LEARNER") {
    return item.status === "VISIBLE" && Boolean(classItem?.learnerIds.includes(actorId));
  }
  if (role === "INSTRUCTOR") {
    return Boolean(classItem?.instructorIds.includes(actorId));
  }
  return true;
}

/** Kiểm tra quyền đọc một chủ đề cụ thể trước khi đọc danh sách bài viết của chủ đề đó. */
async function assertTopicReadAccess(
  serviceContext: LearningServiceContext,
  topicId: string,
  role: string,
  actorId: string,
): Promise<void> {
  const prisma = serviceContext.database();
  if (prisma) {
    const topic = await prisma.forumTopic.findUnique({
      where: { id: topicId },
      include: {
        class: { include: { enrollments: true, instructors: true } },
      },
    });
    if (!topic) throw new NotFoundException("Không tìm thấy chủ đề.");
    if (role === "LEARNER" && topic.status !== "PUBLISHED") {
      throw new NotFoundException("Không tìm thấy chủ đề trong lớp đã ghi danh.");
    }
    serviceContext.assertForumClassAccess(topic.class, role, actorId);
    return;
  }
  const topic = serviceContext.findTopic(topicId);
  if (role === "LEARNER" && topic.status !== "VISIBLE") {
    throw new NotFoundException("Không tìm thấy chủ đề trong lớp đã ghi danh.");
  }
  serviceContext.assertMemoryForumClassAccess(topic.classId, role, actorId);
}
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts

const MANAGER_ROLES = ["SYSTEM_ADMIN", "CENTER_MANAGER"];

/** Thành viên lớp gồm học viên đang học và giảng viên được phân công. */
async function isForumClassMember(
  serviceContext: LearningServiceContext,
  classId: string,
  userId: string,
): Promise<boolean> {
  const prisma = serviceContext.database();
  if (prisma)
    return Boolean(
      await prisma.learningClass.count({
        where: {
          id: classId,
          OR: [
            { enrollments: { some: { learnerId: userId, status: "ACTIVE" } } },
            { instructors: { some: { instructorId: userId } } },
          ],
        },
      }),
    );
  const classItem = serviceContext.findClass(classId);
  return (
    classItem.learnerIds.includes(userId) ||
    classItem.instructorIds.includes(userId)
  );
}

/** Liệt kê chủ đề theo lớp truy cập được, ưu tiên chủ đề ghim rồi mới theo cập nhật. */
export async function listTopics(
  serviceContext: LearningServiceContext,
  role: string,
  actorId: string,
): Promise<ForumTopic[]> {
  const prisma = serviceContext.database();
  if (prisma) {
    const rows = await prisma.forumTopic.findMany({
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
      where: {
        deletedAt: null,
        ...(role === "LEARNER"
          ? {
              status: "PUBLISHED",
              class: {
                enrollments: {
                  some: { learnerId: actorId, status: "ACTIVE" },
                },
              },
            }
          : role === "INSTRUCTOR"
            ? { class: { instructors: { some: { instructorId: actorId } } } }
            : {}),
      },
      include: {
        author: { select: { displayName: true } },
        class: { select: { instructors: { select: { instructorId: true } } } },
        posts: {
          where: { status: "PUBLISHED", deletedAt: null },
          select: { createdAt: true },
        },
      },
=======
      where: buildTopicRoleWhere(role, actorId),
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
    });
    const topics = rows.map((row) => ({
      ...serviceContext.mapTopic(row),
      authorName: row.author.displayName,
      authorIsInstructor: row.class.instructors.some(
        (item) => item.instructorId === row.authorId,
      ),
      replyCount: row.posts.length,
      lastActivityAt: row.posts
        .reduce(
          (latest, post) => (post.createdAt > latest ? post.createdAt : latest),
          row.createdAt,
        )
        .toISOString(),
    }));
    // Chủ đề ghim lên đầu, còn lại theo hoạt động gần nhất.
    return topics.sort(
      (left, right) =>
        Number(right.isPinned) - Number(left.isPinned) ||
        right.lastActivityAt.localeCompare(left.lastActivityAt),
    );
  }
  return serviceContext.topics
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
    .filter((item) => !item.deletedAt)
    .filter((item) => {
      const classItem = serviceContext.classes.find(
        (candidate) => candidate.id === item.classId,
      );
      if (role === "LEARNER")
        return (
          item.status === "VISIBLE" && classItem?.learnerIds.includes(actorId)
        );
      if (role === "INSTRUCTOR")
        return classItem?.instructorIds.includes(actorId);
      return true;
    })
=======
    .filter((item) => canAccessMemoryTopic(serviceContext, item, role, actorId))
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
    .map((item) => ({ ...item, tags: [...item.tags] }));
}

/** Phân trang chủ đề diễn đàn từ DB kèm lọc lớp, ghim, bài của tôi và tìm kiếm cả tiêu đề, nội dung lẫn tags. */
export async function listTopicsPage(
  serviceContext: LearningServiceContext,
  role: string,
  actorId: string,
  filters: ForumTopicPageFilters = {},
): Promise<PaginatedResult<ForumTopic>> {
  const query = filters.query?.trim();
  const classId = filters.classId?.trim();
  if ((query && query.length > 255) || (classId && classId.length > 255)) {
    throw new BadRequestException("Search filters must not exceed 255 characters.");
  }
  const page =
    Number.isSafeInteger(filters.page) &&
    (filters.page ?? 0) > 0 &&
    (filters.page ?? 0) <= 100_000
      ? (filters.page as number)
      : 1;
  const pageSize =
    Number.isInteger(filters.pageSize) && (filters.pageSize ?? 0) > 0
      ? Math.min(filters.pageSize as number, 100)
      : 10;
  const prisma = serviceContext.database();
  if (prisma) {
    const conditions: Prisma.Sql[] = [];
    if (role === "LEARNER") {
      conditions.push(
        Prisma.sql`ft.status::text = 'PUBLISHED' AND EXISTS (SELECT 1 FROM class_enrollments e WHERE e.class_id = ft.class_id AND e.learner_id = ${actorId} AND e.status = 'ACTIVE')`,
      );
    } else if (role === "INSTRUCTOR") {
      conditions.push(
        Prisma.sql`EXISTS (SELECT 1 FROM class_instructors i WHERE i.class_id = ft.class_id AND i.instructor_id = ${actorId})`,
      );
    }
    if (classId) conditions.push(Prisma.sql`ft.class_id = ${classId}`);
    if (filters.pinnedOnly) conditions.push(Prisma.sql`ft.is_pinned = TRUE`);
    if (filters.mineOnly) conditions.push(Prisma.sql`ft.author_id = ${actorId}`);
    if (query) {
      const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
      const tags = Prisma.sql`jsonb_array_elements_text(CASE WHEN jsonb_typeof(ft.tags) = 'array' THEN ft.tags ELSE '[]'::jsonb END)`;
      conditions.push(
        Prisma.sql`(ft.title ILIKE ${pattern} OR ft.body ILIKE ${pattern} OR EXISTS (SELECT 1 FROM ${tags} AS tg(value) WHERE tg.value ILIKE ${pattern}))`,
      );
    }
    const where = conditions.length
      ? Prisma.join(conditions, " AND ")
      : Prisma.sql`TRUE`;
    const { rows, total, safePage, totalPages } = await readWithoutTransaction(prisma,
      async (transaction) => {
        const counts = await transaction.$queryRaw<{ count: bigint }[]>(
          Prisma.sql`SELECT COUNT(*) AS count FROM forum_topics ft WHERE ${where}`,
        );
        const total = Number(counts[0]?.count ?? 0n);
        const totalPages = Math.max(1, Math.ceil(total / pageSize));
        const safePage = Math.min(page, totalPages);
        if (total === 0) {
          return { rows: [], total: 0, safePage, totalPages };
        }
        const offset = (safePage - 1) * pageSize;
        const ids = await transaction.$queryRaw<{ id: string }[]>(
          Prisma.sql`SELECT ft.id FROM forum_topics ft WHERE ${where} ORDER BY ft.is_pinned DESC, ft.created_at DESC, ft.id ASC LIMIT ${pageSize} OFFSET ${offset}`,
        );
        const rows =
          ids.length === 0
            ? []
            : await transaction.forumTopic.findMany({
                where: { id: { in: ids.map((item) => item.id) } },
                orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }, { id: "asc" }],
              });
        return { rows, total, safePage, totalPages };
      }
    );
    return {
      items: rows.map((row) => serviceContext.mapTopic(row)),
      total,
      page: safePage,
      pageSize,
      totalPages,
    };
  }
  const normalizedQuery = query?.toLowerCase() ?? "";
  const filtered = serviceContext.topics
    .filter(
      (item) =>
        canAccessMemoryTopic(serviceContext, item, role, actorId) &&
        (!classId || item.classId === classId) &&
        (!filters.pinnedOnly || item.isPinned) &&
        (!filters.mineOnly || item.authorId === actorId) &&
        (!normalizedQuery ||
          item.title.toLowerCase().includes(normalizedQuery) ||
          item.body.toLowerCase().includes(normalizedQuery) ||
          item.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))),
    )
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.createdAt.localeCompare(a.createdAt))
    .map((item) => ({ ...item, tags: [...item.tags] }));
  return paginateArray(filtered, page, pageSize);
}

/** Kiểm tra thành viên/chính sách nội dung rồi tạo chủ đề và thông báo thành viên lớp. */
export async function createTopic(
  serviceContext: LearningServiceContext,
  classId: string,
  input: Pick<ForumTopic, "title" | "body" | "tags" | "isPinned">,
  authorId: string,
  authorRole = authorId === "usr-learner" ? "LEARNER" : "INSTRUCTOR",
): Promise<ForumTopic> {
  const safeTitle = serviceContext.validateForumContent(input.title, "Tiêu đề");
  const safeBody = serviceContext.validateForumContent(input.body, "Nội dung");
  const prisma = serviceContext.database();
  if (prisma) {
    const classItem = await prisma.learningClass.findUnique({
      where: { id: classId },
      include: { enrollments: true, instructors: true },
    });
    if (!classItem) throw new NotFoundException("Không tìm thấy lớp học.");
    if (classItem.status === "CLOSED")
      throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
    if (
      authorRole === "LEARNER" &&
      !classItem.enrollments.some(
        (item) => item.learnerId === authorId && item.status === "ACTIVE",
      )
    )
      throw new NotFoundException("Học viên không thuộc lớp này.");
    if (
      authorRole === "INSTRUCTOR" &&
      !classItem.instructors.some((item) => item.instructorId === authorId)
    )
      throw new NotFoundException(
        "Giảng viên chưa được phân công vào lớp này.",
      );
    const created = await prisma.$transaction(async (transaction) => {
      const topic = await transaction.forumTopic.create({
        data: {
          id: id("topic"),
          classId,
          authorId,
          title: safeTitle,
          body: safeBody,
          tags: input.tags,
          isPinned: input.isPinned,
          status: "PUBLISHED",
        },
      });
      return topic;
    });
    if (created.status === "PUBLISHED")
      await serviceContext.notifyClassMembers(
        prisma,
        classId,
        "FORUM_TOPIC_CREATED",
        `Chủ đề mới: ${created.title}`,
        created.id,
      );
    return serviceContext.mapTopic(created);
  }
  const classItem = serviceContext.findClass(classId);
  if (classItem.status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
  if (authorRole === "LEARNER" && !classItem.learnerIds.includes(authorId))
    throw new NotFoundException("Học viên không thuộc lớp này.");
  if (
    authorRole === "INSTRUCTOR" &&
    !classItem.instructorIds.includes(authorId)
  )
    throw new NotFoundException("Giảng viên chưa được phân công vào lớp này.");
  const item: ForumTopic = {
    ...input,
    title: safeTitle,
    body: safeBody,
    id: id("topic"),
    classId,
    authorId,
    isLocked: false,
    status: "VISIBLE",
    createdAt: now(),
  };
  serviceContext.topics.unshift(item);
  for (const recipientId of new Set([
    ...classItem.learnerIds,
    ...classItem.instructorIds,
  ]))
    if (recipientId !== authorId)
      serviceContext.notifications.unshift({
        id: id("notification"),
        recipientId,
        type: "FORUM_TOPIC_CREATED",
        title: `Chủ đề mới: ${item.title}`,
        entityType: "FORUM_TOPIC",
        entityId: item.id,
        createdAt: now(),
      });
  return { ...item, tags: [...item.tags] };
}

/** Ghim, khóa hoặc ẩn chủ đề với lý do bắt buộc; giảng viên của lớp hoặc quản lý mới được làm. */
export async function moderateTopic(
  serviceContext: LearningServiceContext,
  topicId: string,
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
  input: {
    isLocked?: boolean;
    isPinned?: boolean;
    isHidden?: boolean;
    reason: string;
  },
  actorId = "usr-instructor",
  actorRole = "INSTRUCTOR",
=======
  input: { isLocked?: boolean; isPinned?: boolean; reason: string },
  actorId: string,
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
): Promise<ForumTopic> {
  const reason = input.reason.trim();
  if (reason.length < 5)
    throw new BadRequestException("Lý do điều phối cần ít nhất 5 ký tự.");
  if (
    input.isLocked === undefined &&
    input.isPinned === undefined &&
    input.isHidden === undefined
  )
    throw new BadRequestException(
      "Cần chọn trạng thái khóa, ghim hoặc ẩn cần thay đổi.",
    );
  const manager = MANAGER_ROLES.includes(actorRole);
  const prisma = serviceContext.database();
  if (prisma) {
    return prisma.$transaction(async (transaction) => {
      const current = await transaction.forumTopic.findFirst({
        where: {
          id: topicId,
          deletedAt: null,
          ...(manager
            ? {}
            : { class: { instructors: { some: { instructorId: actorId } } } }),
        },
        include: { class: true },
      });
      if (!current)
        throw new NotFoundException(
          "Không tìm thấy chủ đề được phép điều phối.",
        );
      if (current.class.status === "CLOSED")
        throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
      const updated = await transaction.forumTopic.update({
        where: { id: topicId },
        data: {
          isLocked: input.isLocked,
          isPinned: input.isPinned,
          status:
            input.isHidden === undefined
              ? undefined
              : input.isHidden
                ? "ARCHIVED"
                : "PUBLISHED",
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: "FORUM_TOPIC_MODERATED",
          entityType: "forum_topic",
          entityId: topicId,
          context: {
            reason,
            before: {
              isLocked: current.isLocked,
              isPinned: current.isPinned,
              status: current.status,
            },
            after: {
              isLocked: updated.isLocked,
              isPinned: updated.isPinned,
              status: updated.status,
            },
          },
        },
      });
      // Tác giả được báo khi chủ đề của mình bị ẩn hoặc được hiện lại.
      if (updated.status !== current.status && current.authorId !== actorId)
        await transaction.notification.create({
          data: {
            id: id("notification"),
            recipientId: current.authorId,
            type: "FORUM_TOPIC_MODERATED",
            title: withReason(
              updated.status === "PUBLISHED"
                ? "Chủ đề của bạn trên diễn đàn đã được hiện lại."
                : "Chủ đề của bạn trên diễn đàn đã bị ẩn.",
              reason,
            ),
            entityType: "FORUM_TOPIC",
            entityId: topicId,
            dedupKey: id("forum-topic-moderated"),
          },
        });
      return serviceContext.mapTopic(updated);
    });
  }
  const current = serviceContext.findTopic(topicId);
  const classItem = serviceContext.findClass(current.classId);
  if (current.deletedAt || (!manager && !classItem.instructorIds.includes(actorId)))
    throw new NotFoundException("Không tìm thấy chủ đề được phép điều phối.");
  if (classItem.status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
  if (input.isLocked !== undefined) current.isLocked = input.isLocked;
  if (input.isPinned !== undefined) current.isPinned = input.isPinned;
  const previousStatus = current.status;
  if (input.isHidden !== undefined)
    current.status = input.isHidden ? "HIDDEN" : "VISIBLE";
  if (current.status !== previousStatus && current.authorId !== actorId)
    serviceContext.notifications.unshift({
      id: id("notification"),
      recipientId: current.authorId,
      type: "FORUM_TOPIC_MODERATED",
      title: withReason(
        current.status === "VISIBLE"
          ? "Chủ đề của bạn trên diễn đàn đã được hiện lại."
          : "Chủ đề của bạn trên diễn đàn đã bị ẩn.",
        reason,
      ),
      entityType: "FORUM_TOPIC",
      entityId: topicId,
      createdAt: now(),
    });
  return { ...current, tags: [...current.tags] };
}

/** Kiểm tra quyền lớp rồi trả cây bài viết, ẩn nội dung đã xóa/kiểm duyệt phù hợp. */
export async function listPosts(
  serviceContext: LearningServiceContext,
  topicId: string,
  role: string,
  actorId: string,
): Promise<ForumPost[]> {
  await assertTopicReadAccess(serviceContext, topicId, role, actorId);
  const prisma = serviceContext.database();
  if (prisma) {
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
    const topic = await prisma.forumTopic.findUnique({
      where: { id: topicId },
      include: {
        class: { include: { enrollments: true, instructors: true } },
      },
    });
    if (!topic) throw new NotFoundException("Không tìm thấy chủ đề.");
    if (role === "LEARNER" && topic.status !== "PUBLISHED")
      throw new NotFoundException(
        "Không tìm thấy chủ đề trong lớp đã ghi danh.",
      );
    if (topic.deletedAt) throw new NotFoundException("Không tìm thấy chủ đề.");
    serviceContext.assertForumClassAccess(topic.class, role, actorId);
=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
    const rows = await prisma.forumPost.findMany({
      where: { topicId },
      include: {
        attachments: { include: { material: { select: { name: true } } } },
        mentions: true,
        author: { select: { displayName: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    const instructorIds = new Set(
      topic.class.instructors.map((item) => item.instructorId),
    );
    const canModerate =
      MANAGER_ROLES.includes(role) ||
      (role === "INSTRUCTOR" && instructorIds.has(actorId));
    const mentionNames = new Map(
      (
        await prisma.user.findMany({
          where: {
            id: {
              in: [
                ...new Set(
                  rows.flatMap((row) =>
                    row.mentions.map((item) => item.mentionedUserId),
                  ),
                ),
              ],
            },
          },
          select: { id: true, displayName: true },
        })
      ).map((user) => [user.id, user.displayName]),
    );
    return rows.map((row) => {
      const post = serviceContext.mapPost(row);
      return {
        ...post,
        authorName: row.author.displayName,
        authorIsInstructor: instructorIds.has(row.authorId),
        mentionedUsers: post.mentionedUserIds.map((userId) => ({
          id: userId,
          displayName: mentionNames.get(userId) ?? userId,
        })),
        attachments:
          post.status === "VISIBLE"
            ? row.attachments.map((item) => ({
                id: item.materialId,
                name: item.material.name,
              }))
            : [],
        hiddenBody:
          canModerate && post.status === "HIDDEN" && !row.deletedAt
            ? row.body
            : undefined,
      };
    });
  }
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
  const topic = serviceContext.findTopic(topicId);
  if (topic.deletedAt) throw new NotFoundException("Không tìm thấy chủ đề.");
  if (role === "LEARNER" && topic.status !== "VISIBLE")
    throw new NotFoundException("Không tìm thấy chủ đề trong lớp đã ghi danh.");
  serviceContext.assertMemoryForumClassAccess(topic.classId, role, actorId);
=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
  return serviceContext.posts
    .filter((item) => item.topicId === topicId)
    .map((item) => ({
      ...item,
      body: item.status === "HIDDEN" ? "[Nội dung đã bị ẩn]" : item.body,
      attachmentIds: item.status === "HIDDEN" ? [] : [...item.attachmentIds],
      mentionedUserIds:
        item.status === "HIDDEN" ? [] : [...item.mentionedUserIds],
    }));
}

/** Phân trang bình luận gốc của chủ đề và kèm đầy đủ phản hồi con của từng gốc đang xem. */
export async function listPostsPage(
  serviceContext: LearningServiceContext,
  topicId: string,
  role: string,
  actorId: string,
  filters: { page?: number; pageSize?: number } = {},
): Promise<ForumPostPageResult> {
  await assertTopicReadAccess(serviceContext, topicId, role, actorId);
  const page =
    Number.isSafeInteger(filters.page) &&
    (filters.page ?? 0) > 0 &&
    (filters.page ?? 0) <= 100_000
      ? (filters.page as number)
      : 1;
  const pageSize =
    Number.isInteger(filters.pageSize) && (filters.pageSize ?? 0) > 0
      ? Math.min(filters.pageSize as number, 100)
      : 15;
  const prisma = serviceContext.database();
  if (prisma) {
    const { combined, totalRoots, totalPosts, safePage, totalPages } =
      await readWithoutTransaction(prisma,
        async (transaction) => {
          const [totalRoots, totalPosts] = await Promise.all([
            transaction.forumPost.count({ where: { topicId, parentId: null } }),
            transaction.forumPost.count({ where: { topicId } }),
          ]);
          const totalPages = Math.max(1, Math.ceil(totalRoots / pageSize));
          const safePage = Math.min(page, totalPages);
          if (totalRoots === 0) {
            return {
              combined: [],
              totalRoots: 0,
              totalPosts,
              safePage,
              totalPages,
            };
          }
          const roots = await transaction.forumPost.findMany({
            where: { topicId, parentId: null },
            include: { attachments: true, mentions: true },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            skip: (safePage - 1) * pageSize,
            take: pageSize,
          });
          const rootIds = roots.map((item) => item.id);
          const level1 = rootIds.length
            ? await transaction.forumPost.findMany({
                where: { topicId, parentId: { in: rootIds } },
                include: { attachments: true, mentions: true },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
              })
            : [];
          const level1Ids = level1.map((item) => item.id);
          const level2 = level1Ids.length
            ? await transaction.forumPost.findMany({
                where: { topicId, parentId: { in: level1Ids } },
                include: { attachments: true, mentions: true },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
              })
            : [];
          return {
            combined: [...roots, ...level1, ...level2],
            totalRoots,
            totalPosts,
            safePage,
            totalPages,
          };
        }
      );
    return {
      items: combined.map((row) => serviceContext.mapPost(row)),
      total: totalRoots,
      totalPosts,
      page: safePage,
      pageSize,
      totalPages,
    };
  }
  const allPosts = serviceContext.posts
    .filter((item) => item.topicId === topicId)
    .map((item) => ({
      ...item,
      body: item.status === "HIDDEN" ? "[Nội dung đã bị ẩn]" : item.body,
      attachmentIds: item.status === "HIDDEN" ? [] : [...item.attachmentIds],
      mentionedUserIds:
        item.status === "HIDDEN" ? [] : [...item.mentionedUserIds],
    }));
  const roots = allPosts.filter((item) => !item.parentId);
  const pagedRoots = paginateArray(roots, page, pageSize);
  const rootIdSet = new Set(pagedRoots.items.map((item) => item.id));
  const level1 = allPosts.filter((item) => item.parentId && rootIdSet.has(item.parentId));
  const level1IdSet = new Set(level1.map((item) => item.id));
  const level2 = allPosts.filter((item) => item.parentId && level1IdSet.has(item.parentId));
  return {
    ...pagedRoots,
    items: [...pagedRoots.items, ...level1, ...level2],
    totalPosts: allPosts.length,
  };
}

/** Validate nội dung, chủ đề chưa khóa, parent/tệp/mention hợp lệ rồi tạo post và thông báo. */
export async function createPost(
  serviceContext: LearningServiceContext,
  topicId: string,
  body: string,
  authorId: string,
  parentId?: string,
  rawAttachmentIds: string[] = [],
  rawMentionedUserIds: string[] = [],
): Promise<ForumPost> {
  const safeBody = serviceContext.validateForumContent(
    body,
    "Nội dung phản hồi",
  );
  const attachmentIds = [...new Set(rawAttachmentIds)];
  const mentionedUserIds = [...new Set(rawMentionedUserIds)].filter(
    (userId) => userId !== authorId,
  );
  if (attachmentIds.length > 5)
    throw new BadRequestException(
      "Mỗi phản hồi chỉ được đính kèm tối đa 5 tệp.",
    );
  if (mentionedUserIds.length > 10)
    throw new BadRequestException(
      "Mỗi phản hồi chỉ được nhắc tối đa 10 thành viên.",
    );
  const prisma = serviceContext.database();
  const since = new Date(Date.now() - 60_000);
  const recentPosts = prisma
    ? await prisma.forumPost.count({ where: { authorId, createdAt: { gte: since } } })
    : serviceContext.posts.filter((post) => post.authorId === authorId && new Date(post.createdAt) >= since).length;
  if (recentPosts >= 5) throw new BadRequestException("Bạn đã vượt giới hạn bài viết trong một phút.");
  if (prisma) {
    const topic = await prisma.forumTopic.findUnique({
      where: { id: topicId },
      include: {
        class: { include: { enrollments: true, instructors: true } },
      },
    });
    if (!topic || topic.deletedAt)
      throw new NotFoundException("Không tìm thấy chủ đề.");
    if (topic.isLocked) throw new BadRequestException("Chủ đề đã khóa.");
    if (topic.status !== "PUBLISHED")
      throw new ConflictException("Chủ đề đang bị ẩn nên không thể đăng bài.");
    if (topic.class.status === "CLOSED")
      throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
    // Thành viên lớp gồm học viên đang ghi danh và giảng viên được phân công (trước đây giảng viên bị 404 trong lớp mình dạy).
    if (
      !topic.class.enrollments.some(
        (item) => item.learnerId === authorId && item.status === "ACTIVE",
      ) &&
      !topic.class.instructors.some((item) => item.instructorId === authorId)
    )
      throw new NotFoundException("Bạn không thuộc lớp của chủ đề.");
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
    const moderationStatus = await serviceContext.enforceForumPolicy(
      prisma,
      authorId,
      safeBody,
    );
=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
    if (parentId) {
      const parent = await prisma.forumPost.findFirst({
        where: { id: parentId, topicId },
        include: { parent: { include: { parent: true } } },
      });
      if (!parent) throw new BadRequestException("Bài cha không hợp lệ.");
      if (parent.parent?.parentId)
        throw new BadRequestException("Phản hồi chỉ được lồng tối đa 2 cấp.");
    }
    const validAttachments = attachmentIds.length
      ? await prisma.material.findMany({
          where: {
            id: { in: attachmentIds },
            visibility: "PUBLISHED",
            quarantinedAt: null,
            OR: [
              { classId: topic.classId },
              { scope: "SHARED", courseId: topic.class.courseId },
            ],
          },
          select: { id: true },
        })
      : [];
    if (validAttachments.length !== attachmentIds.length)
      throw new BadRequestException(
        "Tệp đính kèm phải là học liệu đã phát hành của lớp hoặc dùng chung của môn.",
      );
    const validMentions = mentionedUserIds.length
      ? await prisma.user.findMany({
          where: {
            id: { in: mentionedUserIds },
            OR: [
              {
                enrollments: {
                  some: { classId: topic.classId, status: "ACTIVE" },
                },
              },
              { instructedClasses: { some: { classId: topic.classId } } },
            ],
          },
          select: { id: true },
        })
      : [];
    if (validMentions.length !== mentionedUserIds.length)
      throw new BadRequestException("Chỉ được nhắc thành viên đang thuộc lớp.");
    return prisma.$transaction(async (transaction) => {
      const postId = id("post");
      const post = await transaction.forumPost.create({
        data: {
          id: postId,
          topicId,
          authorId,
          body: safeBody,
          parentId,
          status: "PUBLISHED",
          attachments: {
            create: attachmentIds.map((materialId) => ({ materialId })),
          },
          mentions: {
            create: mentionedUserIds.map((mentionedUserId) => ({
              mentionedUserId,
            })),
          },
        },
        include: { attachments: true, mentions: true },
      });
      if (mentionedUserIds.length && post.status === "PUBLISHED") {
        await transaction.notification.createMany({
          data: mentionedUserIds.map((recipientId) => ({
            id: id("notification"),
            recipientId,
            type: "FORUM_MENTION",
            title: `Bạn được nhắc trong chủ đề ${topic.title}`,
            entityType: "FORUM_POST",
            entityId: postId,
            dedupKey: `forum-mention:${postId}:${recipientId}`,
          })),
          skipDuplicates: true,
        });
      }
      return serviceContext.mapPost(post);
    });
  }
  const topic = serviceContext.findTopic(topicId);
  if (topic.deletedAt) throw new NotFoundException("Không tìm thấy chủ đề.");
  if (topic.isLocked) throw new BadRequestException("Chủ đề đã khóa.");
  if (topic.status !== "VISIBLE")
    throw new ConflictException("Chủ đề đang bị ẩn nên không thể đăng bài.");
  if (serviceContext.findClass(topic.classId).status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
  const classItem = serviceContext.findClass(topic.classId);
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
  if (
    !classItem.learnerIds.includes(authorId) &&
    !classItem.instructorIds.includes(authorId)
  )
    throw new NotFoundException("Bạn không thuộc lớp của chủ đề.");
  const moderationStatus = await serviceContext.enforceMemoryForumPolicy(
    authorId,
    safeBody,
  );
=======
  if (!classItem.learnerIds.includes(authorId) && !classItem.instructorIds.includes(authorId))
    throw new NotFoundException("Bạn không thuộc lớp của chủ đề.");
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
  const parent = parentId
    ? serviceContext.posts.find(
        (item) => item.id === parentId && item.topicId === topicId,
      )
    : undefined;
  if (parentId && !parent)
    throw new BadRequestException("Bài cha không hợp lệ.");
  if (
    parent?.parentId &&
    serviceContext.posts.find((item) => item.id === parent.parentId)?.parentId
  )
    throw new BadRequestException("Phản hồi chỉ được lồng tối đa 2 cấp.");
  if (
    attachmentIds.some(
      (materialId) =>
        !serviceContext.materials.some(
          (item) =>
            item.id === materialId &&
            item.visibility === "PUBLISHED" &&
            (item.classId === topic.classId ||
              (item.scope === "SHARED" && item.courseId === classItem.courseId)),
        ),
    )
  ) {
    throw new BadRequestException(
      "Tệp đính kèm phải là học liệu đã phát hành của lớp hoặc dùng chung của môn.",
    );
  }
  const classMembers = new Set([
    ...classItem.learnerIds,
    ...classItem.instructorIds,
  ]);
  if (mentionedUserIds.some((userId) => !classMembers.has(userId)))
    throw new BadRequestException("Chỉ được nhắc thành viên đang thuộc lớp.");
  const item: ForumPost = {
    id: id("post"),
    topicId,
    authorId,
    body: safeBody,
    parentId,
    status: "VISIBLE",
    attachmentIds,
    mentionedUserIds,
    createdAt: now(),
  };
  serviceContext.posts.push(item);
  for (const recipientId of mentionedUserIds) {
    if (
      !serviceContext.notifications.some(
        (notification) =>
          notification.entityId === item.id &&
          notification.recipientId === recipientId,
      )
    ) {
      serviceContext.notifications.unshift({
        id: id("notification"),
        recipientId,
        type: "FORUM_MENTION",
        title: `Bạn được nhắc trong chủ đề ${topic.title}`,
        entityType: "FORUM_POST",
        entityId: item.id,
        createdAt: now(),
      });
    }
  }
  return {
    ...item,
    attachmentIds: [...item.attachmentIds],
    mentionedUserIds: [...item.mentionedUserIds],
  };
}

/** Thành viên còn hiệu lực của diễn đàn lớp: học viên đang ghi danh hoặc giảng viên đang được phân công. */
async function isActiveForumMember(
  prisma: NonNullable<ReturnType<LearningServiceContext["database"]>>,
  classId: string,
  userId: string,
): Promise<boolean> {
  const [enrollment, instructor] = await Promise.all([
    prisma.classEnrollment.findFirst({ where: { classId, learnerId: userId, status: "ACTIVE" }, select: { id: true } }),
    prisma.classInstructor.findFirst({ where: { classId, instructorId: userId }, select: { classId: true } }),
  ]);
  return Boolean(enrollment || instructor);
}

/** Bản in-memory của isActiveForumMember cho chế độ không kết nối DB. */
function isMemoryForumMember(serviceContext: LearningServiceContext, classId: string, userId: string): boolean {
  const classItem = serviceContext.findClass(classId);
  return classItem.learnerIds.includes(userId) || classItem.instructorIds.includes(userId);
}

/** Cho đúng tác giả sửa bài chưa bị xóa/ẩn và chạy lại chính sách nội dung. */
export async function updatePost(
  serviceContext: LearningServiceContext,
  postId: string,
  body: string,
  authorId: string,
): Promise<ForumPost> {
  const safeBody = serviceContext.validateForumContent(
    body,
    "Nội dung phản hồi",
  );
  const prisma = serviceContext.database();
  if (prisma) {
    const current = await prisma.forumPost.findFirst({
      where: { id: postId, authorId },
      include: {
        topic: { include: { class: true } },
        attachments: true,
        mentions: true,
      },
    });
    if (!current)
      throw new NotFoundException("Không tìm thấy phản hồi được phép sửa.");
    if (current.topic.class.status === "CLOSED")
      throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
    if (
      !(await isForumClassMember(
        serviceContext,
        current.topic.classId,
        authorId,
      ))
    )
=======
    if (!(await isActiveForumMember(prisma, current.topic.classId, authorId)))
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
      throw new ConflictException(
        "Bạn đã rời lớp và không còn quyền sửa bài viết cũ.",
      );
    if (current.deletedAt || current.status !== "PUBLISHED")
      throw new ConflictException("Phản hồi đã bị xóa hoặc ẩn.");
    if (current.topic.isLocked) throw new ConflictException("Chủ đề đã khóa.");
    const history = Array.isArray(current.editHistory)
      ? current.editHistory
      : [];
    return serviceContext.mapPost(
      await prisma.forumPost.update({
        where: { id: postId },
        data: {
          body: safeBody,
          editedAt: new Date(),
          editHistory: [
            ...history,
            { body: current.body, editedAt: new Date().toISOString() },
          ],
        },
        include: { attachments: true, mentions: true },
      }),
    );
  }
  const current = serviceContext.posts.find(
    (item) => item.id === postId && item.authorId === authorId,
  );
  if (!current)
    throw new NotFoundException("Không tìm thấy phản hồi được phép sửa.");
  if (current.deletedAt || current.status !== "VISIBLE")
    throw new ConflictException("Phản hồi đã bị xóa hoặc ẩn.");
  const topic = serviceContext.findTopic(current.topicId);
  if (serviceContext.findClass(topic.classId).status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
  if (!(await isForumClassMember(serviceContext, topic.classId, authorId)))
=======
  if (!isMemoryForumMember(serviceContext, topic.classId, authorId))
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
    throw new ConflictException(
      "Bạn đã rời lớp và không còn quyền sửa bài viết cũ.",
    );
  if (topic.isLocked) throw new ConflictException("Chủ đề đã khóa.");
  current.body = safeBody;
  current.editedAt = now();
  current.editCount = (current.editCount ?? 0) + 1;
  return {
    ...current,
    attachmentIds: [...current.attachmentIds],
    mentionedUserIds: [...current.mentionedUserIds],
  };
}

/** Xóa mềm bài viết của tác giả để giữ tính toàn vẹn chuỗi thảo luận. */
export async function deletePost(
  serviceContext: LearningServiceContext,
  postId: string,
  authorId: string,
): Promise<ForumPost> {
  const prisma = serviceContext.database();
  if (prisma) {
    const current = await prisma.forumPost.findFirst({
      where: { id: postId, authorId },
      include: {
        topic: { include: { class: true } },
        attachments: true,
        mentions: true,
      },
    });
    if (!current)
      throw new NotFoundException("Không tìm thấy phản hồi được phép xóa.");
    if (current.topic.class.status === "CLOSED")
      throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
    if (
      !(await isForumClassMember(
        serviceContext,
        current.topic.classId,
        authorId,
      ))
    )
=======
    if (!(await isActiveForumMember(prisma, current.topic.classId, authorId)))
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
      throw new ConflictException(
        "Bạn đã rời lớp và không còn quyền xóa bài viết cũ.",
      );
    if (current.topic.isLocked) throw new ConflictException("Chủ đề đã khóa.");
    if (current.deletedAt) return serviceContext.mapPost(current);
    return serviceContext.mapPost(
      await prisma.forumPost.update({
        where: { id: postId },
        data: { status: "ARCHIVED", deletedAt: new Date() },
        include: { attachments: true, mentions: true },
      }),
    );
  }
  const current = serviceContext.posts.find(
    (item) => item.id === postId && item.authorId === authorId,
  );
  if (!current)
    throw new NotFoundException("Không tìm thấy phản hồi được phép xóa.");
  const topic = serviceContext.findTopic(current.topicId);
  if (serviceContext.findClass(topic.classId).status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts
  if (!(await isForumClassMember(serviceContext, topic.classId, authorId)))
=======
  if (!isMemoryForumMember(serviceContext, topic.classId, authorId))
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
    throw new ConflictException(
      "Bạn đã rời lớp và không còn quyền xóa bài viết cũ.",
    );
  if (topic.isLocked) throw new ConflictException("Chủ đề đã khóa.");
  current.status = "HIDDEN";
  current.deletedAt ??= now();
  return {
    ...current,
    body: "[Nội dung đã bị xóa]",
    attachmentIds: [],
    mentionedUserIds: [],
  };
}
<<<<<<< HEAD:apps/api/src/learning/operations/learning-forum.ts

/** Ẩn bài vi phạm, lưu lý do kiểm duyệt; giảng viên của lớp hoặc quản lý mới được làm. */
export async function hidePost(
  serviceContext: LearningServiceContext,
  postId: string,
  rawReason: string,
  actorId = "usr-instructor",
  actorRole = "INSTRUCTOR",
): Promise<ForumPost> {
  return setPostVisibility(serviceContext, postId, rawReason, actorId, actorRole, true);
}

/** Khôi phục bài đã bị ẩn khi xét thấy phù hợp; tác giả được báo kèm lý do. */
export async function restorePost(
  serviceContext: LearningServiceContext,
  postId: string,
  rawReason: string,
  actorId: string,
  actorRole: string,
): Promise<ForumPost> {
  return setPostVisibility(serviceContext, postId, rawReason, actorId, actorRole, false);
}

/** Ẩn hoặc hiện lại bài viết chưa bị tác giả xóa, ghi audit và báo tác giả. */
async function setPostVisibility(
  serviceContext: LearningServiceContext,
  postId: string,
  rawReason: string,
  actorId: string,
  actorRole: string,
  hidden: boolean,
): Promise<ForumPost> {
  const manager = MANAGER_ROLES.includes(actorRole);
  const reason = rawReason.trim();
  if (reason.length < 5)
    throw new BadRequestException(
      hidden
        ? "Lý do ẩn cần ít nhất 5 ký tự."
        : "Lý do khôi phục cần ít nhất 5 ký tự.",
    );
  const title = withReason(
    hidden
      ? "Bài viết của bạn trên diễn đàn đã bị ẩn."
      : "Bài viết của bạn trên diễn đàn đã được khôi phục.",
    reason,
  );
  const prisma = serviceContext.database();
  if (prisma) {
    return prisma.$transaction(async (transaction) => {
      const current = await transaction.forumPost.findFirst({
        where: {
          id: postId,
          ...(manager
            ? {}
            : {
                topic: {
                  class: { instructors: { some: { instructorId: actorId } } },
                },
              }),
        },
        include: {
          topic: { include: { class: true } },
          attachments: true,
          mentions: true,
        },
      });
      if (!current)
        throw new NotFoundException(
          "Không tìm thấy phản hồi được phép kiểm duyệt.",
        );
      if (current.topic.class.status === "CLOSED")
        throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
      if (current.deletedAt)
        throw new ConflictException("Bài viết đã bị tác giả xóa.");
      if ((current.status === "PUBLISHED") !== hidden)
        throw new ConflictException(
          hidden ? "Bài viết đã bị ẩn trước đó." : "Bài viết đang hiển thị.",
        );
      const updated = await transaction.forumPost.update({
        where: { id: postId },
        data: { status: hidden ? "ARCHIVED" : "PUBLISHED" },
        include: { attachments: true, mentions: true },
      });
      await transaction.auditLog.create({
        data: {
          actorId,
          action: hidden ? "FORUM_POST_HIDDEN" : "FORUM_POST_RESTORED",
          entityType: "forum_post",
          entityId: postId,
          context: { reason, authorId: current.authorId },
        },
      });
      if (current.authorId !== actorId)
        await transaction.notification.create({
          data: {
            id: id("notification"),
            recipientId: current.authorId,
            type: "FORUM_POST_MODERATED",
            title,
            entityType: "FORUM_POST",
            entityId: postId,
            dedupKey: id("forum-post-moderated"),
          },
        });
      return serviceContext.mapPost(updated);
    });
  }
  const current = serviceContext.findPost(postId);
  const classItem = serviceContext.findClass(
    serviceContext.findTopic(current.topicId).classId,
  );
  if (!manager && !classItem.instructorIds.includes(actorId))
    throw new NotFoundException(
      "Không tìm thấy phản hồi được phép kiểm duyệt.",
    );
  if (classItem.status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
  if (current.deletedAt)
    throw new ConflictException("Bài viết đã bị tác giả xóa.");
  if ((current.status === "VISIBLE") !== hidden)
    throw new ConflictException(
      hidden ? "Bài viết đã bị ẩn trước đó." : "Bài viết đang hiển thị.",
    );
  current.status = hidden ? "HIDDEN" : "VISIBLE";
  if (current.authorId !== actorId)
    serviceContext.notifications.unshift({
      id: id("notification"),
      recipientId: current.authorId,
      type: "FORUM_POST_MODERATED",
      title,
      entityType: "FORUM_POST",
      entityId: postId,
      createdAt: now(),
    });
  return hidden
    ? { ...current, body: "[Nội dung đã bị ẩn]", attachmentIds: [], mentionedUserIds: [] }
    : { ...current, attachmentIds: [...current.attachmentIds], mentionedUserIds: [...current.mentionedUserIds] };
}

/** Tìm chủ đề chứa một bài viết để liên kết trong thông báo mở đúng luồng thảo luận. */
export async function locatePost(
  serviceContext: LearningServiceContext,
  postId: string,
  role: string,
  actorId: string,
): Promise<{ topicId: string; classId: string }> {
  const prisma = serviceContext.database();
  if (prisma) {
    const post = await prisma.forumPost.findUnique({
      where: { id: postId },
      select: {
        topicId: true,
        topic: {
          select: {
            classId: true,
            deletedAt: true,
            status: true,
            class: { include: { enrollments: true, instructors: true } },
          },
        },
      },
    });
    if (
      !post ||
      post.topic.deletedAt ||
      (role === "LEARNER" && post.topic.status !== "PUBLISHED")
    )
      throw new NotFoundException("Không tìm thấy bài viết.");
    serviceContext.assertForumClassAccess(post.topic.class, role, actorId);
    return { topicId: post.topicId, classId: post.topic.classId };
  }
  const post = serviceContext.findPost(postId);
  const topic = serviceContext.findTopic(post.topicId);
  if (topic.deletedAt || (role === "LEARNER" && topic.status !== "VISIBLE"))
    throw new NotFoundException("Không tìm thấy bài viết.");
  serviceContext.assertMemoryForumClassAccess(topic.classId, role, actorId);
  return { topicId: topic.id, classId: topic.classId };
}

/** Lấy chủ đề của chính tác giả để sửa/xóa: chưa xóa, lớp chưa đóng, chủ đề chưa khóa và tác giả còn thuộc lớp. */
async function ownTopicForChange(
  serviceContext: LearningServiceContext,
  topicId: string,
  authorId: string,
  verb: "sửa" | "xóa",
): Promise<void> {
  const prisma = serviceContext.database();
  const topic = prisma
    ? await prisma.forumTopic.findFirst({
        where: { id: topicId, authorId, deletedAt: null },
        include: { class: true },
      })
    : serviceContext.topics.find(
        (item) =>
          item.id === topicId && item.authorId === authorId && !item.deletedAt,
      );
  if (!topic)
    throw new NotFoundException(`Không tìm thấy chủ đề được phép ${verb}.`);
  const classStatus =
    "class" in topic
      ? topic.class.status
      : serviceContext.findClass(topic.classId).status;
  if (classStatus === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
  if (topic.isLocked) throw new ConflictException("Chủ đề đã khóa.");
  if (!(await isForumClassMember(serviceContext, topic.classId, authorId)))
    throw new ConflictException(
      `Bạn đã rời lớp và không còn quyền ${verb} chủ đề cũ.`,
    );
}

/** Tác giả sửa tiêu đề và nội dung chủ đề của mình. */
export async function updateTopic(
  serviceContext: LearningServiceContext,
  topicId: string,
  input: { title: string; body: string },
  authorId: string,
): Promise<ForumTopic> {
  const safeTitle = serviceContext.validateForumContent(input.title, "Tiêu đề");
  const safeBody = serviceContext.validateForumContent(input.body, "Nội dung");
  await ownTopicForChange(serviceContext, topicId, authorId, "sửa");
  const prisma = serviceContext.database();
  if (prisma)
    return serviceContext.mapTopic(
      await prisma.forumTopic.update({
        where: { id: topicId },
        data: { title: safeTitle, body: safeBody, editedAt: new Date() },
      }),
    );
  const current = serviceContext.findTopic(topicId);
  Object.assign(current, { title: safeTitle, body: safeBody, editedAt: now() });
  return { ...current, tags: [...current.tags] };
}

/** Tác giả xóa mềm chủ đề của mình; chủ đề biến khỏi danh sách nhưng báo cáo cũ vẫn tra được. */
export async function deleteTopic(
  serviceContext: LearningServiceContext,
  topicId: string,
  authorId: string,
): Promise<void> {
  await ownTopicForChange(serviceContext, topicId, authorId, "xóa");
  const prisma = serviceContext.database();
  if (prisma) {
    await prisma.forumTopic.update({
      where: { id: topicId },
      data: { status: "ARCHIVED", deletedAt: new Date() },
    });
    return;
  }
  const current = serviceContext.findTopic(topicId);
  current.status = "HIDDEN";
  current.deletedAt = now();
}

/** Thành viên lớp (tên thật, có phải giảng viên) để chọn người nhắc tên trong diễn đàn. */
export async function listForumMembers(
  serviceContext: LearningServiceContext,
  classId: string,
  role: string,
  actorId: string,
): Promise<Array<{ id: string; displayName: string; isInstructor: boolean }>> {
  const prisma = serviceContext.database();
  if (prisma) {
    const classItem = await prisma.learningClass.findUnique({
      where: { id: classId },
      include: {
        enrollments: {
          where: { status: "ACTIVE" },
          include: { learner: { select: { displayName: true } } },
        },
        instructors: {
          include: { instructor: { select: { displayName: true } } },
        },
      },
    });
    if (!classItem) throw new NotFoundException("Không tìm thấy lớp học.");
    serviceContext.assertForumClassAccess(classItem, role, actorId);
    return [
      ...classItem.instructors.map((item) => ({
        id: item.instructorId,
        displayName: item.instructor.displayName,
        isInstructor: true,
      })),
      ...classItem.enrollments.map((item) => ({
        id: item.learnerId,
        displayName: item.learner.displayName,
        isInstructor: false,
      })),
    ];
  }
  serviceContext.assertMemoryForumClassAccess(classId, role, actorId);
  const classItem = serviceContext.findClass(classId);
  return [
    ...classItem.instructorIds.map((id) => ({ id, displayName: id, isInstructor: true })),
    ...classItem.learnerIds.map((id) => ({ id, displayName: id, isInstructor: false })),
  ];
}
=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/operations/forum/learning-forum.ts
