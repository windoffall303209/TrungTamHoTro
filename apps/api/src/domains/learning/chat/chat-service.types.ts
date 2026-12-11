import type { Prisma } from "../../../generated/prisma/client.js";
import type { ChatDirectoryEntry } from "./chat.types.js";

export type ConversationRow = Prisma.ChatConversationGetPayload<{
  include: {
    members: { include: { user: true } };
    messages: {
      include: {
        sender: true;
        replyTo: { include: { sender: true } };
        attachments: true;
        mentions: true;
      };
    };
  };
}>;

export type MessageRow = Prisma.ChatMessageGetPayload<{
  include: {
    sender: true;
    replyTo: { include: { sender: true } };
    attachments: true;
    mentions: true;
  };
}>;

export type DirectoryClassRow = Prisma.LearningClassGetPayload<{
  include: {
    instructors: {
      include: {
        instructor: { include: { roles: { include: { role: true } } } };
      };
    };
    enrollments: {
      include: { learner: { include: { roles: { include: { role: true } } } } };
    };
  };
}>;

export type ConversationMembershipRow = Prisma.ChatConversationMemberGetPayload<{
  include: { conversation: true };
}>;

export type ChatStreamCursor = { sequence: bigint };

export interface SqlChatAttachmentJson {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: string | number;
}

export interface SqlChatMessageJson {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarObjectKey: string | null;
  senderAvatarUpdatedAt: string | Date | null;
  clientMessageId: string;
  content: string;
  contextType: string | null;
  contextId: string | null;
  createdAt: string | Date;
  replyTo: { id: string; senderName: string; content: string } | null;
  attachments: SqlChatAttachmentJson[];
  mentionedUserIds: string[];
}

export interface SqlChatMemberJson {
  userId: string;
  displayName: string;
  avatarObjectKey: string | null;
  avatarUpdatedAt: string | Date | null;
  roleCode: string;
  status: "ACTIVE" | "REMOVED";
}

export interface SqlConversationSummaryRow {
  id: string;
  type: "DIRECT";
  updatedAt: Date | string;
  actorStatus: "ACTIVE" | "REMOVED";
  actorMutedUntil: Date | string | null;
  unreadCount: number;
  membersJson: SqlChatMemberJson[] | string | null;
  lastMessageJson: SqlChatMessageJson | string | null;
}

export interface SqlMessageListRow {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarObjectKey: string | null;
  senderAvatarUpdatedAt: Date | null;
  clientMessageId: string;
  content: string;
  contextType: string | null;
  contextId: string | null;
  createdAt: Date;
  replyToId: string | null;
  replyToSenderName: string | null;
  replyToContent: string | null;
  attachmentsJson: SqlChatAttachmentJson[] | string | null;
  mentionsJson: string[] | string | null;
}

export interface SqlDirectTargetEligibilityRow {
  targetId: string;
  targetRoles: string[] | null;
  actorRoles: string[] | null;
  allowed: boolean;
}

export interface UploadedChatFile {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

/** Chuyển giá trị JSON hoặc chuỗi JSON từ PostgreSQL về đúng kiểu đối tượng đã khai báo. */
export function parseJsonField<T>(raw: T | string | null | undefined, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === "string") return JSON.parse(raw) as T;
  return raw;
}

/** Chuẩn hóa giá trị thời gian trả về từ driver PostgreSQL sang đối tượng Date hợp lệ. */
export function toDateValue(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  return value instanceof Date ? value : new Date(value);
}

/** Tạo khóa chuẩn hóa duy nhất cho mỗi cặp (contextType, contextId) khi gom lô kiểm quyền thẻ ngữ cảnh. */
export function contextCacheKey(
  type: "ASSIGNMENT" | "EXAM" | "MATERIAL",
  contextId: string,
): string {
  return `${type}:${contextId}`;
}

/** Chọn vai trò đại diện ổn định cho nhãn danh bạ. */
export function primaryChatRole(roles: string[]): ChatDirectoryEntry["roleCode"] {
  for (const role of [
    "SYSTEM_ADMIN",
    "CENTER_MANAGER",
    "INSTRUCTOR",
    "LEARNER",
  ] as const) {
    if (roles.includes(role)) return role;
  }
  return "LEARNER";
}

/** Tạo đường dẫn avatar công khai, thay đổi khi người dùng cập nhật ảnh. */
export function chatAvatarUrl(user: {
  id: string;
  avatarObjectKey: string | null;
  avatarUpdatedAt: Date | null;
}): string | undefined {
  return user.avatarObjectKey
    ? `/account/users/${encodeURIComponent(user.id)}/avatar?v=${user.avatarUpdatedAt?.getTime() ?? 0}`
    : undefined;
}

/** Chuẩn hóa chuỗi tìm kiếm để tên có dấu và không dấu cho cùng kết quả. */
export function normalizeChatSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .trim()
    .toLowerCase();
}
