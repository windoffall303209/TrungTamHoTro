// Bộ biểu tượng cảm xúc cố định, giống nhóm mặc định của Teams.
export const CHAT_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

export interface ChatDirectoryEntry {
  id: string;
  displayName: string;
  avatarUrl?: string;
  roleCode: "SYSTEM_ADMIN" | "CENTER_MANAGER" | "INSTRUCTOR" | "LEARNER";
  sharedClasses: Array<{ id: string; code: string; name: string }>;
}

interface ChatMemberView {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  roleCode: string;
  status: "ACTIVE" | "REMOVED";
}

export interface ChatMessageView {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string;
  clientMessageId: string;
  /** Rỗng khi tin đã bị thu hồi. */
  content: string;
  replyTo?: { id: string; senderName: string; content: string; recalled?: boolean };
  attachments: Array<{ id: string; originalName: string; mimeType: string; sizeBytes: number; canPreview: boolean }>;
  mentionedUserIds: string[];
  context?: { type: "ASSIGNMENT" | "EXAM" | "MATERIAL"; id: string; title: string; href: string };
  reactions: Array<{ emoji: string; count: number; mine: boolean }>;
  editedAt?: string;
  /** Có giá trị khi tin đã bị người gửi hoặc quản lý thu hồi. */
  recalled?: "SENDER" | "MODERATOR";
  /** Chỉ người gửi thấy: tin bị quản lý thu hồi còn kháng nghị được, đang chờ hay đã có kết luận. */
  appeal?: "AVAILABLE" | "PENDING" | "DONE";
  createdAt: string;
}

export interface ChatConversationView {
  id: string;
  type: "DIRECT" | "CLASS";
  classId?: string;
  title: string;
  members: ChatMemberView[];
  lastMessage?: ChatMessageView;
  unreadCount: number;
  readOnly: boolean;
  mutedUntil?: string;
  /** Chỉ có ở chat riêng: lúc người còn lại đọc gần nhất, dùng để hiện "Đã xem". */
  peerLastReadAt?: string;
  /** Chỉ có ở chat riêng: người dùng hiện tại đang chặn người còn lại. */
  blockedByMe?: boolean;
  updatedAt: string;
}

export interface ChatReportView {
  id: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED" | "APPEALED" | "RESTORED";
  reason: string;
  reporterName: string;
  createdAt: string;
  resolution?: string;
  resolvedAt?: string;
  appeal?: { reason: string; appealedAt: string; resolution?: string; resolvedAt?: string };
  conversationType: "DIRECT" | "CLASS";
  conversationTitle: string;
  message: {
    id: string;
    senderName: string;
    content: string;
    attachmentNames: string[];
    createdAt: string;
    recalled: boolean;
  };
}

export interface ChatMessagePage {
  items: ChatMessageView[];
  nextCursor?: string;
}
