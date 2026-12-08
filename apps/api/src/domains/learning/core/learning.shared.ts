import { randomUUID } from "node:crypto";
import { Prisma } from "../../../generated/prisma/client.js";
import type { ExamSourceFile } from "../../system/ai/ai-provider.service.js";
import type {
  LearningClass,
  LearningMaterial,
} from "./learning.types.js";

/** Lấy thời điểm hiện tại theo định dạng ISO để lưu và trả về nhất quán. */
export const now = (): string => new Date().toISOString();

/** Tạo mã định danh có tiền tố nghiệp vụ và UUID để tránh trùng lặp. */
export const id = (prefix: string): string => `${prefix}-${randomUUID()}`;

<<<<<<< HEAD:apps/api/src/learning/learning.shared.ts
/** Ghép lý do vào tiêu đề thông báo và cắt bớt để vừa cột 255 ký tự. */
export const withReason = (prefix: string, reason: string): string => {
  const full = `${prefix} Lý do: ${reason}`;
  return full.length <= 255 ? full : `${full.slice(0, 254)}…`;
};

/** Nhận diện lỗi ràng buộc duy nhất của Prisma để chuyển thành thông báo nghiệp vụ. */
export const isUniqueConstraintError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "P2002";
=======
/** Sao chép dữ liệu lớp và tách hai danh sách thành viên khỏi trạng thái trong bộ nhớ. */
export const copyLearningClass = (item: LearningClass): LearningClass => ({
  ...item,
  instructorIds: [...item.instructorIds],
  learnerIds: [...item.learnerIds],
});
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/core/learning.shared.ts

export type ClassWithMembers = Prisma.LearningClassGetPayload<{
  include: { instructors: true; enrollments: true };
}>;

export type ExamWithQuestions = Prisma.ExamGetPayload<{
  include: { questions: true };
}>;

export type AttemptWithAnswers = Prisma.ExamAttemptGetPayload<{
  include: { answers: true };
}>;

export type ForumPostWithRelations = Prisma.ForumPostGetPayload<{
  include: { attachments: true; mentions: true };
}>;

export type SupportTicketWithAttachments = Prisma.SupportTicketGetPayload<{
  include: { attachments: true };
}>;

export interface UploadedMaterialFile {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
  /** Đường dẫn tạm nội bộ cho học liệu lớn; khi đó buffer chỉ chứa phần đầu để nhận diện định dạng. */
  path?: string;
}

export interface MaterialDownload {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}

export type MaterialAccessAction = "PREVIEW" | "DOWNLOAD";

export interface MaterialSearchResult {
  items: LearningMaterial[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MaterialSummaryBucket {
  classId: string;
  folder: string;
  kind: "materials" | "lectures";
  count: number;
}

export interface QuestionSummary {
  total: number;
  multipleChoice: number;
  essay: number;
}

export interface ExamGenerationContext {
  courseId: string;
  courseName: string;
  courseDescription: string;
  sourceFiles: ExamSourceFile[];
}

export type MemoryQuestionImage = {
  objectKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
  buffer: Buffer;
};

export type MemoryAttendanceInterval = {
  sessionId: string;
  learnerId: string;
  joinedAt: string;
  leftAt?: string;
  source: "APP" | "PROVIDER";
};
