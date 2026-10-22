import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import {
  id,
  isUniqueConstraintError,
  now,
  withReason,
} from "../learning.shared.js";
import type {
  ContentReport,
  LearningNotification,
  ModerationContext,
} from "../learning.types.js";
import type { LearningServiceContext } from "../learning.context.js";

/** Liệt kê thông báo của đúng người nhận theo thời gian mới nhất. */
export async function listNotifications(
  serviceContext: LearningServiceContext,
  recipientId = "usr-learner",
): Promise<LearningNotification[]> {
  const prisma = serviceContext.database();
  if (prisma) {
    const rows = await prisma.notification.findMany({
      where: { recipientId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      recipientId: row.recipientId,
      type: row.type,
      title: row.title,
      entityType: row.entityType,
      entityId: row.entityId,
      readAt: row.readAt?.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }));
  }
  return serviceContext.notifications
    .filter((item) => item.recipientId === recipientId)
    .map((item) => ({ ...item }));
}

/** Đánh dấu đã đọc bằng điều kiện recipientId để ngăn sửa thông báo người khác. */
export async function markNotificationRead(
  serviceContext: LearningServiceContext,
  notificationId: string,
  recipientId = "usr-learner",
): Promise<LearningNotification> {
  const prisma = serviceContext.database();
  if (prisma) {
    const existing = await prisma.notification.findFirst({
      where: { id: notificationId, recipientId },
    });
    if (!existing) throw new NotFoundException("Không tìm thấy thông báo.");
    const row = await prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? new Date() },
    });
    return {
      id: row.id,
      recipientId: row.recipientId,
      type: row.type,
      title: row.title,
      entityType: row.entityType,
      entityId: row.entityId,
      readAt: row.readAt?.toISOString(),
      createdAt: row.createdAt.toISOString(),
    };
  }
  const item = serviceContext.notifications.find(
    (notification) =>
      notification.id === notificationId &&
      notification.recipientId === recipientId,
  );
  if (!item) throw new NotFoundException("Không tìm thấy thông báo.");
  item.readAt ??= now();
  return { ...item };
}

/** Đánh dấu mọi thông báo chưa đọc của người nhận trong một lần cập nhật. */
export async function markAllNotificationsRead(
  serviceContext: LearningServiceContext,
  recipientId: string,
): Promise<{ readAt: string; count: number }> {
  const readAt = new Date();
  const prisma = serviceContext.database();
  if (prisma) {
    const { count } = await prisma.notification.updateMany({
      where: { recipientId, readAt: null },
      data: { readAt },
    });
    return { readAt: readAt.toISOString(), count };
  }
  let count = 0;
  for (const item of serviceContext.notifications)
    if (item.recipientId === recipientId && !item.readAt) {
      item.readAt = readAt.toISOString();
      count += 1;
    }
  return { readAt: readAt.toISOString(), count };
}

/** Thông báo kết quả kiểm duyệt cho người báo cáo, tác giả nội dung và quản trị khi chuyển cấp. */
function moderationNotices(
  action: "HIDE_CONTENT" | "KEEP_CONTENT" | "ESCALATE_ADMIN",
  reason: string,
  reporterId: string,
  targetAuthorId: string,
  restored: boolean,
  adminIds: string[],
): Array<{ recipientId: string; title: string }> {
  const notices = [
    {
      recipientId: reporterId,
      title:
        action === "HIDE_CONTENT"
          ? withReason("Báo cáo diễn đàn của bạn đã được xử lý: nội dung đã bị ẩn.", reason)
          : action === "KEEP_CONTENT"
            ? withReason("Báo cáo diễn đàn của bạn đã được xem xét: nội dung được giữ lại.", reason)
            : "Báo cáo diễn đàn của bạn đã được chuyển lên quản trị hệ thống.",
    },
  ];
  // Tác giả chỉ được báo khi nội dung của họ thực sự bị ẩn hoặc được khôi phục.
  if (action === "HIDE_CONTENT")
    notices.push({
      recipientId: targetAuthorId,
      title: withReason("Nội dung của bạn trên diễn đàn đã bị ẩn.", reason),
    });
  if (action === "KEEP_CONTENT" && restored)
    notices.push({
      recipientId: targetAuthorId,
      title: withReason("Nội dung của bạn trên diễn đàn đã được khôi phục.", reason),
    });
  for (const adminId of adminIds)
    notices.push({
      recipientId: adminId,
      title: "Có báo cáo diễn đàn được chuyển cấp cần xử lý",
    });
  return notices;
}

/** Kiểm tra đối tượng tồn tại và tạo báo cáo tránh trùng đang mở từ cùng người gửi. */
export async function reportContent(
  serviceContext: LearningServiceContext,
  input: Pick<
    ContentReport,
    "targetType" | "targetId" | "reporterId" | "reason" | "details"
  >,
): Promise<ContentReport> {
  const prisma = serviceContext.database();
  if (prisma) {
    const target =
      input.targetType === "POST"
        ? await prisma.forumPost
            .findFirst({
              where: {
                id: input.targetId,
                topic: {
                  class: {
                    enrollments: {
                      some: { learnerId: input.reporterId, status: "ACTIVE" },
                    },
                  },
                },
              },
              select: {
                authorId: true,
                topic: { select: { class: { select: { status: true } } } },
              },
            })
            .then((row) =>
              row
                ? { authorId: row.authorId, classStatus: row.topic.class.status }
                : null,
            )
        : await prisma.forumTopic
            .findFirst({
              where: {
                id: input.targetId,
                class: {
                  enrollments: {
                    some: { learnerId: input.reporterId, status: "ACTIVE" },
                  },
                },
              },
              select: { authorId: true, class: { select: { status: true } } },
            })
            .then((row) =>
              row ? { authorId: row.authorId, classStatus: row.class.status } : null,
            );
    if (!target)
      throw new NotFoundException("Không tìm thấy nội dung cần báo cáo.");
    if (target.classStatus === "CLOSED")
      throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
    try {
      return serviceContext.mapReport(
        await prisma.contentReport.create({
          data: { id: id("report"), ...input, targetAuthorId: target.authorId },
          include: { actions: true },
        }),
      );
    } catch (error) {
      if (isUniqueConstraintError(error))
        throw new ConflictException("Bạn đã báo cáo nội dung này.");
      throw error;
    }
  }
  const targetPost = serviceContext.posts.find(
    (post) => post.id === input.targetId,
  );
  const targetTopic =
    input.targetType === "TOPIC"
      ? serviceContext.topics.find((item) => item.id === input.targetId)
      : serviceContext.topics.find((topic) => topic.id === targetPost?.topicId);
  const targetClassId = targetTopic?.classId;
  const targetAuthorId =
    input.targetType === "TOPIC" ? targetTopic?.authorId : targetPost?.authorId;
  if (
    !targetClassId ||
    !serviceContext
      .findClass(targetClassId)
      .learnerIds.includes(input.reporterId)
  )
    throw new NotFoundException(
      "Không tìm thấy nội dung trong lớp đã ghi danh.",
    );
  if (serviceContext.findClass(targetClassId).status === "CLOSED")
    throw new ConflictException("Lớp đã lưu trữ và chỉ cho phép đọc.");
  if (
    serviceContext.reports.some(
      (item) =>
        item.targetId === input.targetId &&
        item.reporterId === input.reporterId &&
        item.status === "OPEN",
    )
  )
    throw new ConflictException("Bạn đã báo cáo nội dung này.");
  const timestamp = now();
  const item: ContentReport = {
    ...input,
    targetAuthorId,
    id: id("report"),
    status: "OPEN",
    escalationLevel: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    actions: [],
  };
  serviceContext.reports.unshift(item);
  return { ...item };
}

/** Liệt kê hàng đợi kiểm duyệt cùng lịch sử hành động. */
export async function listReports(
  serviceContext: LearningServiceContext,
): Promise<ContentReport[]> {
  const prisma = serviceContext.database();
  if (prisma) {
    const rows = await prisma.contentReport.findMany({
      include: { actions: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => serviceContext.mapReport(row));
  }
  return serviceContext.reports.map((item) => ({ ...item }));
}

/** Góc nhìn của người dùng: tác giả bị xử lý không thấy ai đã báo cáo và mô tả chi tiết. */
function viewerReport(
  report: ContentReport,
  userId: string,
  location: { topicId?: string; title?: string },
): ContentReport {
  const asAuthor = report.reporterId !== userId;
  return {
    ...report,
    ...(asAuthor ? { reporterId: "", details: "" } : {}),
    viewerRole: asAuthor ? "AUTHOR" : "REPORTER",
    topicId: location.topicId,
    targetTitle: location.title,
  };
}

/** Liệt kê báo cáo mình đã gửi và hồ sơ đã ẩn nội dung của mình để có thể kháng nghị. */
export async function listLearnerReports(
  serviceContext: LearningServiceContext,
  learnerId = "usr-learner",
): Promise<ContentReport[]> {
  const prisma = serviceContext.database();
  if (prisma) {
    const rows = await prisma.contentReport.findMany({
      where: {
        OR: [
          { reporterId: learnerId },
          {
            targetAuthorId: learnerId,
            actions: { some: { action: "HIDE_CONTENT" } },
          },
        ],
      },
      include: { actions: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const [posts, topics] = await Promise.all([
      prisma.forumPost.findMany({
        where: {
          id: {
            in: rows
              .filter((row) => row.targetType === "POST")
              .map((row) => row.targetId),
          },
        },
        select: { id: true, topicId: true, topic: { select: { title: true } } },
      }),
      prisma.forumTopic.findMany({
        where: {
          id: {
            in: rows
              .filter((row) => row.targetType === "TOPIC")
              .map((row) => row.targetId),
          },
        },
        select: { id: true, title: true },
      }),
    ]);
    const locations = new Map<string, { topicId: string; title: string }>([
      ...posts.map(
        (post) =>
          [post.id, { topicId: post.topicId, title: post.topic.title }] as const,
      ),
      ...topics.map(
        (topic) => [topic.id, { topicId: topic.id, title: topic.title }] as const,
      ),
    ]);
    return rows.map((row) =>
      viewerReport(
        serviceContext.mapReport(row),
        learnerId,
        locations.get(row.targetId) ?? {},
      ),
    );
  }
  return serviceContext.reports
    .filter(
      (item) =>
        item.reporterId === learnerId ||
        (item.targetAuthorId === learnerId &&
          item.actions.some((action) => action.action === "HIDE_CONTENT")),
    )
    .map((item) => {
      const topic = serviceContext.topics.find(
        (candidate) =>
          candidate.id ===
          (item.targetType === "TOPIC"
            ? item.targetId
            : serviceContext.posts.find((post) => post.id === item.targetId)
                ?.topicId),
      );
      return viewerReport(
        { ...item, actions: item.actions.map((action) => ({ ...action })) },
        learnerId,
        { topicId: topic?.id, title: topic?.title },
      );
    });
}

/** Tên lớp và tên người đăng để người kiểm duyệt đọc được hồ sơ thay vì mã. */
async function reportContextNames(
  prisma: NonNullable<ReturnType<LearningServiceContext["database"]>>,
  classId: string,
  authorId: string,
): Promise<{ className?: string; authorName?: string }> {
  const [classItem, author] = await Promise.all([
    prisma.learningClass.findUnique({
      where: { id: classId },
      select: { code: true, name: true },
    }),
    prisma.user.findUnique({
      where: { id: authorId },
      select: { displayName: true },
    }),
  ]);
  return {
    className: classItem ? `${classItem.code} — ${classItem.name}` : undefined,
    authorName: author?.displayName,
  };
}

/** Ghép báo cáo với nội dung đích và ngữ cảnh lân cận để ra quyết định. */
export async function getReportContext(
  serviceContext: LearningServiceContext,
  reportId: string,
): Promise<ModerationContext> {
  const prisma = serviceContext.database();
  if (prisma) {
    const report = await prisma.contentReport.findUnique({
      where: { id: reportId },
      include: { actions: { orderBy: { createdAt: "asc" } } },
    });
    if (!report) throw new NotFoundException("Không tìm thấy báo cáo.");
    if (report.targetType === "TOPIC") {
      const topic = await prisma.forumTopic.findUnique({
        where: { id: report.targetId },
        include: { posts: { orderBy: { createdAt: "asc" }, take: 20 } },
      });
      if (!topic)
        throw new NotFoundException("Nội dung báo cáo không còn tồn tại.");
      const names = await reportContextNames(prisma, topic.classId, topic.authorId);
      return {
        report: serviceContext.mapReport(report),
        classId: topic.classId,
        className: names.className,
        topicTitle: topic.title,
        targetAuthorId: topic.authorId,
        targetAuthorName: names.authorName,
        targetBody: topic.body,
        surroundingPosts: topic.posts.map((post) => ({
          id: post.id,
          authorId: post.authorId,
          body: post.body,
          createdAt: post.createdAt.toISOString(),
        })),
      };
    }
    const post = await prisma.forumPost.findUnique({
      where: { id: report.targetId },
      include: {
        topic: {
          include: { posts: { orderBy: { createdAt: "asc" }, take: 20 } },
        },
      },
    });
    if (!post)
      throw new NotFoundException("Nội dung báo cáo không còn tồn tại.");
    const names = await reportContextNames(prisma, post.topic.classId, post.authorId);
    return {
      report: serviceContext.mapReport(report),
      classId: post.topic.classId,
      className: names.className,
      topicTitle: post.topic.title,
      targetAuthorId: post.authorId,
      targetAuthorName: names.authorName,
      targetBody: post.body,
      surroundingPosts: post.topic.posts.map((item) => ({
        id: item.id,
        authorId: item.authorId,
        body: item.body,
        createdAt: item.createdAt.toISOString(),
      })),
    };
  }
  const report = serviceContext.findReport(reportId);
  const topic =
    report.targetType === "TOPIC"
      ? serviceContext.findTopic(report.targetId)
      : serviceContext.findTopic(
          serviceContext.findPost(report.targetId).topicId,
        );
  const target =
    report.targetType === "TOPIC"
      ? { authorId: topic.authorId, body: topic.body }
      : serviceContext.findPost(report.targetId);
  return {
    report: {
      ...report,
      actions: report.actions.map((action) => ({ ...action })),
    },
    classId: topic.classId,
    topicTitle: topic.title,
    targetAuthorId: target.authorId,
    targetBody: target.body,
    surroundingPosts: serviceContext.posts
      .filter((post) => post.topicId === topic.id)
      .map((post) => ({
        id: post.id,
        authorId: post.authorId,
        body: post.body,
        createdAt: post.createdAt,
      })),
  };
}

/** Chặn nhận xử lý khi báo cáo đã chuyển cấp (trừ quản trị), đang có người khác giữ hoặc đã kết luận. */
function assertClaimable(
  report: {
    status: string;
    assignedToId?: string | null;
    escalationLevel: number;
  },
  moderatorRole: string,
): void {
  if (report.escalationLevel > 0 && moderatorRole !== "SYSTEM_ADMIN")
    throw new ConflictException(
      "Báo cáo đã chuyển cấp và chỉ quản trị hệ thống được nhận xử lý.",
    );
  if (report.status === "IN_REVIEW" && report.assignedToId)
    throw new ConflictException("Báo cáo đang do quản lý khác xử lý.");
  // IN_REVIEW chưa có người giữ là hồ sơ vừa được kháng nghị.
  if (!["OPEN", "ESCALATED", "IN_REVIEW"].includes(report.status))
    throw new ConflictException(
      "Chỉ báo cáo đang mở hoặc đã chuyển cấp mới có thể nhận xử lý.",
    );
}

/** Nhận quyền xử lý báo cáo bằng cập nhật có điều kiện để tránh claim đồng thời. */
export async function claimReport(
  serviceContext: LearningServiceContext,
  reportId: string,
  moderatorId = "usr-manager",
  moderatorRole = "CENTER_MANAGER",
): Promise<ContentReport> {
  const prisma = serviceContext.database();
  if (prisma) {
    return prisma.$transaction(async (transaction) => {
      const current = await transaction.contentReport.findUnique({
        where: { id: reportId },
      });
      if (!current) throw new NotFoundException("Không tìm thấy báo cáo.");
      if (
        current.status === "IN_REVIEW" &&
        current.assignedToId === moderatorId
      )
        return serviceContext.mapReport(
          await transaction.contentReport.findUniqueOrThrow({
            where: { id: reportId },
            include: { actions: { orderBy: { createdAt: "asc" } } },
          }),
        );
      assertClaimable(current, moderatorRole);
      // Chỉ một người thắng khi hai quản lý cùng bấm nhận: dòng đã đổi thì điều kiện không còn khớp.
      const { count } = await transaction.contentReport.updateMany({
        where: {
          id: reportId,
          status: current.status,
          assignedToId: current.assignedToId,
        },
        data: { status: "IN_REVIEW", assignedToId: moderatorId },
      });
      if (!count)
        throw new ConflictException("Báo cáo vừa được người khác nhận xử lý.");
      await transaction.moderationAction.create({
        data: {
          id: id("mod-action"),
          reportId,
          actorId: moderatorId,
          action: "CLAIM",
          reason: "Nhận xử lý báo cáo",
          previousStatus: current.status,
          nextStatus: "IN_REVIEW",
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: moderatorId,
          action: "FORUM_REPORT_CLAIM",
          entityType: "content_report",
          entityId: reportId,
          context: {
            previousStatus: current.status,
            nextStatus: "IN_REVIEW",
          },
        },
      });
      return serviceContext.mapReport(
        await transaction.contentReport.findUniqueOrThrow({
          where: { id: reportId },
          include: { actions: { orderBy: { createdAt: "asc" } } },
        }),
      );
    });
  }
  const current = serviceContext.findReport(reportId);
  if (current.status === "IN_REVIEW" && current.assignedToId === moderatorId)
    return {
      ...current,
      actions: current.actions.map((action) => ({ ...action })),
    };
  assertClaimable(current, moderatorRole);
  serviceContext.recordMemoryModeration(
    current,
    moderatorId,
    "CLAIM",
    "Nhận xử lý báo cáo",
    "IN_REVIEW",
  );
  current.assignedToId = moderatorId;
  return {
    ...current,
    actions: current.actions.map((action) => ({ ...action })),
  };
}

/** Áp dụng hành động kiểm duyệt, ghi action history và thông báo các bên liên quan. */
export async function resolveReport(
  serviceContext: LearningServiceContext,
  reportId: string,
  action: "HIDE_CONTENT" | "KEEP_CONTENT" | "ESCALATE_ADMIN",
  resolution: string,
  moderatorId = "usr-manager",
  moderatorRole = "CENTER_MANAGER",
): Promise<ContentReport> {
  const normalizedResolution = resolution.trim();
  if (normalizedResolution.length < 3)
    throw new BadRequestException("Lý do xử lý phải có ít nhất 3 ký tự.");
  const nextStatus =
    action === "HIDE_CONTENT"
      ? "RESOLVED"
      : action === "KEEP_CONTENT"
        ? "REJECTED"
        : "ESCALATED";
  const prisma = serviceContext.database();
  if (prisma) {
    return prisma.$transaction(async (transaction) => {
      const item = await transaction.contentReport.findUnique({
        where: { id: reportId },
        include: { actions: { select: { action: true } } },
      });
      if (!item) throw new NotFoundException("Không tìm thấy báo cáo.");
      if (item.escalationLevel > 0 && moderatorRole !== "SYSTEM_ADMIN")
        throw new ConflictException(
          "Báo cáo đã chuyển cấp và chỉ quản trị hệ thống được kết luận.",
        );
      if (!["OPEN", "IN_REVIEW", "ESCALATED"].includes(item.status))
        throw new ConflictException("Báo cáo đã được xử lý.");
      if (action === "ESCALATE_ADMIN" && moderatorRole === "SYSTEM_ADMIN")
        throw new ConflictException(
          "Quản trị hệ thống phải đưa ra kết luận cuối cùng.",
        );
      if (item.assignedToId && item.assignedToId !== moderatorId)
        throw new ConflictException("Báo cáo đang do quản lý khác xử lý.");
      let targetAuthorId: string | undefined;
      if (item.targetType === "POST") {
        targetAuthorId = (
          await transaction.forumPost.findUnique({
            where: { id: item.targetId },
            select: { authorId: true },
          })
        )?.authorId;
      } else {
        targetAuthorId = (
          await transaction.forumTopic.findUnique({
            where: { id: item.targetId },
            select: { authorId: true },
          })
        )?.authorId;
      }
      if (!targetAuthorId)
        throw new NotFoundException("Nội dung báo cáo không còn tồn tại.");
      // Kết luận có điều kiện: hai người cùng gửi thì chỉ một người được ghi nhận.
      const { count } = await transaction.contentReport.updateMany({
        where: {
          id: reportId,
          status: item.status,
          assignedToId: item.assignedToId,
        },
        data: {
          status: nextStatus,
          assignedToId: moderatorId,
          targetAuthorId: item.targetAuthorId ?? targetAuthorId,
          escalationLevel:
            action === "ESCALATE_ADMIN" ? { increment: 1 } : undefined,
          resolution: normalizedResolution,
          resolvedAt: action === "ESCALATE_ADMIN" ? null : new Date(),
        },
      });
      if (!count)
        throw new ConflictException("Báo cáo vừa được người khác xử lý.");
      // "Giữ nội dung" chỉ khôi phục khi chính hồ sơ này từng ẩn nội dung (kháng nghị thành công),
      // không đụng tới nội dung bị ẩn hay khóa vì lý do khác.
      const restored =
        action === "KEEP_CONTENT" &&
        item.actions.some((record) => record.action === "HIDE_CONTENT");
      if (action === "HIDE_CONTENT" || restored) {
        const status = action === "HIDE_CONTENT" ? "ARCHIVED" : "PUBLISHED";
        if (item.targetType === "POST")
          await transaction.forumPost.updateMany({
            where: { id: item.targetId, deletedAt: null },
            data: { status },
          });
        else
          await transaction.forumTopic.updateMany({
            where: { id: item.targetId, deletedAt: null },
            data: { status },
          });
      }
      const actionRow = await transaction.moderationAction.create({
        data: {
          id: id("mod-action"),
          reportId,
          actorId: moderatorId,
          action,
          reason: normalizedResolution,
          previousStatus: item.status,
          nextStatus,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: moderatorId,
          action: `FORUM_REPORT_${action}`,
          entityType: "content_report",
          entityId: reportId,
          context: {
            targetType: item.targetType,
            targetId: item.targetId,
            previousStatus: item.status,
            nextStatus,
            resolution: normalizedResolution,
          },
        },
      });
      const adminIds =
        action === "ESCALATE_ADMIN"
          ? await serviceContext.userIdsForRole(transaction, "SYSTEM_ADMIN")
          : [];
      // Khóa chống trùng theo hành động để quyết định sau kháng nghị vẫn được báo.
      await transaction.notification.createMany({
        data: moderationNotices(
          action,
          normalizedResolution,
          item.reporterId,
          targetAuthorId,
          restored,
          adminIds,
        ).map((notice) => ({
          id: id("notification"),
          recipientId: notice.recipientId,
          type: "FORUM_MODERATION",
          title: notice.title,
          entityType: "CONTENT_REPORT",
          entityId: reportId,
          dedupKey: `forum-report:${actionRow.id}:${notice.recipientId}`,
        })),
        skipDuplicates: true,
      });
      return serviceContext.mapReport(
        await transaction.contentReport.findUniqueOrThrow({
          where: { id: reportId },
          include: { actions: { orderBy: { createdAt: "asc" } } },
        }),
      );
    });
  }
  const item = serviceContext.findReport(reportId);
  if (item.escalationLevel > 0 && moderatorRole !== "SYSTEM_ADMIN")
    throw new ConflictException(
      "Báo cáo đã chuyển cấp và chỉ quản trị hệ thống được kết luận.",
    );
  if (!["OPEN", "IN_REVIEW", "ESCALATED"].includes(item.status))
    throw new ConflictException("Báo cáo đã được xử lý.");
  if (action === "ESCALATE_ADMIN" && moderatorRole === "SYSTEM_ADMIN")
    throw new ConflictException(
      "Quản trị hệ thống phải đưa ra kết luận cuối cùng.",
    );
  if (item.assignedToId && item.assignedToId !== moderatorId)
    throw new ConflictException("Báo cáo đang do quản lý khác xử lý.");
  const topic =
    item.targetType === "TOPIC"
      ? serviceContext.findTopic(item.targetId)
      : serviceContext.findTopic(
          serviceContext.findPost(item.targetId).topicId,
        );
  const targetAuthorId =
    item.targetType === "TOPIC"
      ? topic.authorId
      : serviceContext.findPost(item.targetId).authorId;
  const restored =
    action === "KEEP_CONTENT" &&
    item.actions.some((record) => record.action === "HIDE_CONTENT");
  if (action === "HIDE_CONTENT" || restored) {
    const target =
      item.targetType === "TOPIC" ? topic : serviceContext.findPost(item.targetId);
    if (!target.deletedAt)
      target.status = action === "HIDE_CONTENT" ? "HIDDEN" : "VISIBLE";
  }
  serviceContext.recordMemoryModeration(
    item,
    moderatorId,
    action,
    normalizedResolution,
    nextStatus,
  );
  item.assignedToId = moderatorId;
  item.targetAuthorId ??= targetAuthorId;
  item.resolution = normalizedResolution;
  item.escalationLevel += action === "ESCALATE_ADMIN" ? 1 : 0;
  if (action !== "ESCALATE_ADMIN") item.resolvedAt = now();
  for (const notice of moderationNotices(
    action,
    normalizedResolution,
    item.reporterId,
    targetAuthorId,
    restored,
    action === "ESCALATE_ADMIN"
      ? [serviceContext.userIdForRole("SYSTEM_ADMIN")]
      : [],
  ))
    serviceContext.notifications.unshift({
      id: id("notification"),
      recipientId: notice.recipientId,
      type: "FORUM_MODERATION",
      title: notice.title,
      entityType: "CONTENT_REPORT",
      entityId: reportId,
      createdAt: now(),
    });
  return { ...item, actions: item.actions.map((record) => ({ ...record })) };
}

/** Nội dung bị ẩn thì tác giả kháng nghị; báo cáo bị bác thì người báo cáo kháng nghị; mỗi hồ sơ một lần. */
function assertAppealable(
  report: {
    status: string;
    reporterId: string;
    targetAuthorId?: string | null;
    appealedAt?: Date | string | null;
  },
  userId: string,
): void {
  if (!["RESOLVED", "REJECTED"].includes(report.status))
    throw new ConflictException("Chỉ kết quả đã xử lý mới có thể kháng nghị.");
  if (report.appealedAt)
    throw new ConflictException("Báo cáo này đã được kháng nghị trước đó.");
  const affected =
    report.status === "RESOLVED"
      ? report.targetAuthorId === userId
      : report.reporterId === userId;
  if (!affected)
    throw new ConflictException(
      "Chỉ người chịu ảnh hưởng của quyết định mới được kháng nghị.",
    );
}

/** Mở kháng nghị một lần cho người chịu ảnh hưởng của quyết định và đưa hồ sơ lại vào hàng đợi. */
export async function appealReport(
  serviceContext: LearningServiceContext,
  reportId: string,
  reason: string,
  learnerId = "usr-learner",
): Promise<ContentReport> {
  const normalizedReason = reason.trim();
  if (normalizedReason.length < 10)
    throw new BadRequestException("Lý do kháng nghị phải có ít nhất 10 ký tự.");
  const prisma = serviceContext.database();
  if (prisma) {
    return prisma.$transaction(async (transaction) => {
      const item = await transaction.contentReport.findFirst({
        where: {
          id: reportId,
          OR: [{ reporterId: learnerId }, { targetAuthorId: learnerId }],
        },
      });
      if (!item)
        throw new NotFoundException(
          "Không tìm thấy báo cáo được phép kháng nghị.",
        );
      assertAppealable(item, learnerId);
      await transaction.moderationAction.create({
        data: {
          id: id("mod-action"),
          reportId,
          actorId: learnerId,
          action: "APPEAL",
          reason: normalizedReason,
          previousStatus: item.status,
          nextStatus: "IN_REVIEW",
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: learnerId,
          action: "FORUM_REPORT_APPEAL",
          entityType: "content_report",
          entityId: reportId,
          context: { reason: normalizedReason, previousStatus: item.status },
        },
      });
      // Hồ sơ đã chuyển cấp thì chỉ quản trị hệ thống xem lại được.
      const managerIds = await serviceContext.userIdsForRole(
        transaction,
        item.escalationLevel > 0 ? "SYSTEM_ADMIN" : "CENTER_MANAGER",
      );
      await transaction.notification.createMany({
        data: managerIds.map((recipientId) => ({
          id: id("notification"),
          recipientId,
          type: "FORUM_MODERATION_APPEAL",
          title: "Có kháng nghị kiểm duyệt mới",
          entityType: "CONTENT_REPORT",
          entityId: reportId,
          dedupKey: `forum-report:${reportId}:appeal:${recipientId}`,
        })),
        skipDuplicates: true,
      });
      return serviceContext.mapReport(
        await transaction.contentReport.update({
          where: { id: reportId },
          data: {
            status: "IN_REVIEW",
            assignedToId: null,
            appealReason: normalizedReason,
            appealedAt: new Date(),
            resolvedAt: null,
          },
          include: { actions: { orderBy: { createdAt: "asc" } } },
        }),
      );
    });
  }
  const item = serviceContext.reports.find(
    (report) =>
      report.id === reportId &&
      (report.reporterId === learnerId || report.targetAuthorId === learnerId),
  );
  if (!item)
    throw new NotFoundException("Không tìm thấy báo cáo được phép kháng nghị.");
  assertAppealable(item, learnerId);
  serviceContext.recordMemoryModeration(
    item,
    learnerId,
    "APPEAL",
    normalizedReason,
    "IN_REVIEW",
  );
  item.assignedToId = undefined;
  item.appealReason = normalizedReason;
  item.appealedAt = now();
  item.resolvedAt = undefined;
  serviceContext.notifications.unshift({
    id: id("notification"),
    recipientId: serviceContext.userIdForRole(
      item.escalationLevel > 0 ? "SYSTEM_ADMIN" : "CENTER_MANAGER",
    ),
    type: "FORUM_MODERATION_APPEAL",
    title: "Có kháng nghị kiểm duyệt mới",
    entityType: "CONTENT_REPORT",
    entityId: reportId,
    createdAt: now(),
  });
  return { ...item, actions: item.actions.map((record) => ({ ...record })) };
}
