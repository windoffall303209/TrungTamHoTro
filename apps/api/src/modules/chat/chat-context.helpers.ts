import { BadRequestException } from "@nestjs/common";
import type { PrismaService } from "../../core/database/prisma.service.js";
import { assertSafeUpload } from "../../shared/validation/file-signature.js";
import type { ChatMessageView } from "./chat.types.js";
import { contextCacheKey, type UploadedChatFile } from "./chat-service.types.js";

/** Kiểm tra quyền xem một đối tượng đính kèm cho toàn bộ thành viên đang hoạt động theo lô, loại bỏ N+1 theo sĩ số lớp. */
export async function canAllUsersAccessContext(
  prisma: PrismaService,
  type: "ASSIGNMENT" | "EXAM" | "MATERIAL",
  contextId: string,
  userIds: string[],
): Promise<boolean> {
  const uniqueUserIds = [...new Set(userIds)];
  if (!uniqueUserIds.length) return true;
  const resource =
    type === "ASSIGNMENT"
      ? await prisma.assignment.findUnique({
          where: { id: contextId },
          select: { classId: true, hidden: true },
        })
      : type === "MATERIAL"
        ? await prisma.material.findUnique({
            where: { id: contextId },
            select: { classId: true, visibility: true },
          })
        : await prisma.exam.findUnique({
            where: { id: contextId },
            select: { classId: true, hidden: true },
          });
  const classId = resource?.classId;
  if (!classId) return false;
  const hidden = Boolean(
    ("hidden" in resource && resource.hidden) ||
    ("visibility" in resource && resource.visibility !== "PUBLISHED"),
  );
  const [staffUsers, instructors, enrollments] = await Promise.all([
    prisma.user.findMany({
      where: {
        id: { in: uniqueUserIds },
        roles: { some: { role: { code: { in: ["SYSTEM_ADMIN", "CENTER_MANAGER"] } } } },
      },
      select: { id: true },
    }),
    prisma.classInstructor.findMany({
      where: { classId, instructorId: { in: uniqueUserIds } },
      select: { instructorId: true },
    }),
    hidden
      ? Promise.resolve([])
      : prisma.classEnrollment.findMany({
          where: { classId, learnerId: { in: uniqueUserIds }, status: "ACTIVE" },
          select: { learnerId: true },
        }),
  ]);
  const allowedIds = new Set<string>([
    ...staffUsers.map((item) => item.id),
    ...instructors.map((item) => item.instructorId),
    ...enrollments.map((item) => item.learnerId),
  ]);
  return uniqueUserIds.every((uid) => allowedIds.has(uid));
}

/** Gom lô đọc và kiểm quyền mọi thẻ ngữ cảnh xuất hiện trong trang tin nhắn để loại bỏ hoàn toàn N+1 và truy vấn lặp. */
export async function resolveContextCardsForActor(
  prisma: PrismaService,
  actorId: string,
  refs: Array<{ contextType: string | null; contextId: string | null }>,
): Promise<Map<string, ChatMessageView["context"]>> {
  const result = new Map<string, ChatMessageView["context"]>();
  const assignmentIds = new Set<string>();
  const examIds = new Set<string>();
  const materialIds = new Set<string>();
  for (const ref of refs) {
    if (!ref.contextType || !ref.contextId) continue;
    if (ref.contextType === "ASSIGNMENT") assignmentIds.add(ref.contextId);
    else if (ref.contextType === "EXAM") examIds.add(ref.contextId);
    else if (ref.contextType === "MATERIAL") materialIds.add(ref.contextId);
  }
  if (!assignmentIds.size && !examIds.size && !materialIds.size) return result;

  const [assignments, exams, materials, actorStaff] = await Promise.all([
    assignmentIds.size
      ? prisma.assignment.findMany({
          where: { id: { in: [...assignmentIds] } },
          select: { id: true, title: true, classId: true, hidden: true },
        })
      : Promise.resolve([]),
    examIds.size
      ? prisma.exam.findMany({
          where: { id: { in: [...examIds] } },
          select: { id: true, title: true, classId: true, hidden: true },
        })
      : Promise.resolve([]),
    materialIds.size
      ? prisma.material.findMany({
          where: { id: { in: [...materialIds] } },
          select: {
            id: true,
            name: true,
            classId: true,
            visibility: true,
            quarantinedAt: true,
          },
        })
      : Promise.resolve([]),
    prisma.user.findFirst({
      where: {
        id: actorId,
        roles: { some: { role: { code: { in: ["SYSTEM_ADMIN", "CENTER_MANAGER"] } } } },
      },
      select: { id: true },
    }),
  ]);

  const isStaff = Boolean(actorStaff);
  const referencedClassIds = new Set<string>();
  for (const item of assignments) if (item.classId) referencedClassIds.add(item.classId);
  for (const item of exams) if (item.classId) referencedClassIds.add(item.classId);
  for (const item of materials) if (item.classId) referencedClassIds.add(item.classId);

  const instructorClasses = new Set<string>();
  const learnerClasses = new Set<string>();
  if (!isStaff && referencedClassIds.size) {
    const classIdList = [...referencedClassIds];
    const [instructed, enrolled] = await Promise.all([
      prisma.classInstructor.findMany({
        where: { classId: { in: classIdList }, instructorId: actorId },
        select: { classId: true },
      }),
      prisma.classEnrollment.findMany({
        where: { classId: { in: classIdList }, learnerId: actorId, status: "ACTIVE" },
        select: { classId: true },
      }),
    ]);
    for (const row of instructed) instructorClasses.add(row.classId);
    for (const row of enrolled) learnerClasses.add(row.classId);
  }

  /** Kiểm tra người đọc hiện tại có quyền xem đối tượng thuộc một lớp và trạng thái ẩn/hiện hay không. */
  const canViewClassResource = (classId: string | null, hidden: boolean): boolean => {
    if (!classId) return false;
    if (isStaff || instructorClasses.has(classId)) return true;
    return !hidden && learnerClasses.has(classId);
  };

  for (const item of assignments) {
    if (!canViewClassResource(item.classId, item.hidden)) continue;
    result.set(contextCacheKey("ASSIGNMENT", item.id), {
      type: "ASSIGNMENT",
      id: item.id,
      title: item.title,
      href: `/academic?classId=${encodeURIComponent(item.classId)}&assignmentId=${encodeURIComponent(item.id)}`,
    });
  }
  for (const item of exams) {
    if (!canViewClassResource(item.classId, item.hidden)) continue;
    result.set(contextCacheKey("EXAM", item.id), {
      type: "EXAM",
      id: item.id,
      title: item.title,
      href: `/exams?classId=${encodeURIComponent(item.classId)}&examId=${encodeURIComponent(item.id)}`,
    });
  }
  for (const item of materials) {
    const hidden = item.visibility !== "PUBLISHED";
    if (!canViewClassResource(item.classId, hidden)) continue;
    if (item.visibility !== "PUBLISHED" || item.quarantinedAt) continue;
    result.set(contextCacheKey("MATERIAL", item.id), {
      type: "MATERIAL",
      id: item.id,
      title: item.name,
      href: item.classId
        ? `/materials?classId=${encodeURIComponent(item.classId)}&materialId=${encodeURIComponent(item.id)}`
        : `/materials?materialId=${encodeURIComponent(item.id)}`,
    });
  }
  return result;
}

/** Giới hạn và xác thực định dạng tệp (MIME + magic bytes + cấu trúc DOCX) trước khi quét virus/lưu storage. */
export async function validateChatFiles(files: UploadedChatFile[]): Promise<void> {
  if (files.length > 5) {
    throw new BadRequestException("Mỗi tin nhắn được đính kèm tối đa 5 tệp.");
  }
  const allowed = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ]);
  for (const file of files) {
    if (!file.originalName.trim() || file.originalName.length > 255) {
      throw new BadRequestException("Tên tệp chat không hợp lệ.");
    }
    if (
      file.size <= 0 ||
      file.size > 10 * 1024 * 1024 ||
      file.buffer.length !== file.size
    ) {
      throw new BadRequestException(
        `Tệp ${file.originalName} phải có dung lượng từ 1 byte đến 10 MB.`,
      );
    }
    if (!allowed.has(file.mimeType)) {
      throw new BadRequestException(
        `Định dạng tệp ${file.originalName} không được hỗ trợ trong chat.`,
      );
    }
    // Không tin MIME client khai báo: nội dung phải khớp chữ ký định dạng.
    await assertSafeUpload(file);
  }
}
