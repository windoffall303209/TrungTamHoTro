import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  type MessageEvent,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { PrismaService } from "../database/prisma.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { AntivirusService } from "../infrastructure/antivirus.service.js";
import { ObjectStorageService } from "../infrastructure/object-storage.service.js";
import { withReason } from "./learning.shared.js";
import { userIdsForRole } from "./operations/learning-providers.js";
import {
  CHAT_REACTIONS,
  type ChatConversationView,
  type ChatDirectoryEntry,
  type ChatMessagePage,
  type ChatMessageView,
  type ChatReportView,
=======
import type { AuthenticatedSession } from "../../../auth/auth.service.js";
import { PrismaService } from "../../../database/prisma.service.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { AntivirusService } from "../../../infrastructure/antivirus.service.js";
import { ObjectStorageService } from "../../../infrastructure/object-storage.service.js";
import type {
  ChatConversationView,
  ChatDirectoryEntry,
  ChatMessagePage,
  ChatMessageView,
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
} from "./chat.types.js";
import { defer, from, interval, type Observable } from "rxjs";
import { concatMap, finalize, mergeMap } from "rxjs/operators";
import { assertSafeUpload } from "../../../infrastructure/file-signature.js";

// Dữ liệu kèm theo mỗi tin nhắn khi ánh xạ ra giao diện.
const messageInclude = {
  sender: true,
  replyTo: { include: { sender: true } },
  attachments: true,
  mentions: true,
  reactions: true,
} as const satisfies Prisma.ChatMessageInclude;

type ConversationRow = Prisma.ChatConversationGetPayload<{
  include: {
    class: true;
    members: { include: { user: true } };
    messages: { include: typeof messageInclude };
  };
}>;
type MessageRow = Prisma.ChatMessageGetPayload<{
  include: typeof messageInclude;
}>;
type DirectoryClassRow = Prisma.LearningClassGetPayload<{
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
type ConversationMembershipRow = Prisma.ChatConversationMemberGetPayload<{
  include: { conversation: { include: { class: true } } };
}>;
type ChatStreamCursor = { createdAt: Date; id: string };
export interface UploadedChatFile {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
/** Quản lý danh bạ và hội thoại theo quan hệ lớp, không mở rộng phạm vi từ dữ liệu hồ sơ riêng tư. */
export class ChatService {
  private static readonly CLASS_SYNC_TTL_MS = 15_000;
  private readonly activeViewers = new Map<string, Map<symbol, number>>();
  // Mốc đồng bộ gần nhất và lượt đồng bộ đang chạy của từng hội thoại lớp, dùng cho đường đọc lặp lại.
  private readonly classSyncState = new Map<string, { syncedAt: number; pending?: Promise<void> }>();
  constructor(
    private readonly prisma: PrismaService,
    private readonly objectStorage: ObjectStorageService,
    private readonly antivirus: AntivirusService,
  ) {}

  /** Tìm người có thể liên hệ bằng tên không dấu, mã tài khoản hoặc lớp chung. */
  async directory(
    session: AuthenticatedSession,
    query = "",
    limit = 500,
  ): Promise<ChatDirectoryEntry[]> {
    if (typeof query !== "string")
      throw new BadRequestException("Từ khóa tìm liên hệ không hợp lệ.");
    const classes = await this.accessibleDirectoryClasses(session);
    const entries = new Map<string, ChatDirectoryEntry>();
    for (const classItem of classes) {
      const sharedClass = {
        id: classItem.id,
        code: classItem.code,
        name: classItem.name,
      };
      for (const member of [
        ...classItem.instructors.map((item) => item.instructor),
        ...classItem.enrollments.map((item) => item.learner),
      ]) {
        if (member.id === session.user.id || member.status !== "ACTIVE")
          continue;
        const roleCode = this.primaryRole(
          member.roles.map((item) => item.role.code),
        );
        if (
          session.roleCode === "LEARNER" &&
          !["LEARNER", "INSTRUCTOR"].includes(roleCode)
        )
          continue;
        const current = entries.get(member.id) ?? {
          id: member.id,
          displayName: member.displayName,
          avatarUrl: this.avatarUrl(member),
          roleCode,
          sharedClasses: [],
        };
        if (!current.sharedClasses.some((item) => item.id === classItem.id))
          current.sharedClasses.push(sharedClass);
        entries.set(member.id, current);
      }
    }
    if (
      session.roleCode === "CENTER_MANAGER" ||
      session.roleCode === "SYSTEM_ADMIN"
    ) {
      const users = await this.prisma.user.findMany({
        where: { status: "ACTIVE", id: { not: session.user.id } },
        include: { roles: { include: { role: true } } },
      });
      for (const user of users)
        entries.set(
          user.id,
          entries.get(user.id) ?? {
            id: user.id,
            displayName: user.displayName,
            avatarUrl: this.avatarUrl(user),
            roleCode: this.primaryRole(
              user.roles.map((item) => item.role.code),
            ),
            sharedClasses: [],
          },
        );
    }
    // Quản trị viên và quản lý luôn xuất hiện trong danh bạ của giảng viên/học viên.
    if (session.roleCode === "LEARNER" || session.roleCode === "INSTRUCTOR") {
      const staff = await this.prisma.user.findMany({
        where: {
          status: "ACTIVE",
          id: { not: session.user.id },
          roles: { some: { role: { code: { in: ["SYSTEM_ADMIN", "CENTER_MANAGER"] } } } },
        },
        include: { roles: { include: { role: true } } },
      });
      for (const user of staff) {
        if (!entries.has(user.id))
          entries.set(user.id, {
            id: user.id,
            displayName: user.displayName,
            avatarUrl: this.avatarUrl(user),
            roleCode: this.primaryRole(user.roles.map((item) => item.role.code)),
            sharedClasses: [],
          });
      }
    }
    const previousDirects = await this.prisma.chatConversation.findMany({
      where: {
        type: "DIRECT",
        members: { some: { userId: session.user.id, status: "ACTIVE" } },
        messages: { some: {} },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        updatedAt: true,
        members: {
          where: { userId: { not: session.user.id }, user: { status: "ACTIVE" } },
          select: { user: { include: { roles: { include: { role: true } } } } },
        },
      },
    });
    const recentRank = new Map<string, number>();
    for (const conversation of previousDirects) {
      for (const { user } of conversation.members) {
        if (!recentRank.has(user.id)) recentRank.set(user.id, recentRank.size);
        if (!entries.has(user.id))
          entries.set(user.id, {
            id: user.id,
            displayName: user.displayName,
            avatarUrl: this.avatarUrl(user),
            roleCode: this.primaryRole(user.roles.map((item) => item.role.code)),
            sharedClasses: [],
          });
      }
    }
    const roleRank: Record<ChatDirectoryEntry["roleCode"], number> = {
      SYSTEM_ADMIN: 0,
      CENTER_MANAGER: 1,
      INSTRUCTOR: 2,
      LEARNER: 3,
    };
    const normalized = this.searchText(query);
    return [...entries.values()]
      .filter(
        (entry) =>
          !normalized ||
          this.searchText(
            `${entry.displayName} ${entry.id} ${entry.sharedClasses.map((item) => `${item.code} ${item.name}`).join(" ")}`,
          ).includes(normalized),
      )
      .sort((left, right) => {
        const leftRecent = recentRank.get(left.id);
        const rightRecent = recentRank.get(right.id);
        if (leftRecent !== undefined || rightRecent !== undefined)
          return (leftRecent ?? Number.MAX_SAFE_INTEGER) - (rightRecent ?? Number.MAX_SAFE_INTEGER);
        return roleRank[left.roleCode] - roleRank[right.roleCode] ||
          left.displayName.localeCompare(right.displayName, "vi");
      })
      .slice(0, limit);
  }

  /** Mở đúng một hội thoại riêng cho một cặp người dùng, chống tạo trùng bằng directKey. */
  async openDirect(
    session: AuthenticatedSession,
    targetUserId: string,
  ): Promise<ChatConversationView> {
    if (targetUserId === session.user.id)
      throw new BadRequestException(
        "Không thể tự mở hội thoại với chính mình.",
      );
    const allowed = await this.directory(session, "", Number.MAX_SAFE_INTEGER);
    if (!allowed.some((entry) => entry.id === targetUserId))
      throw new NotFoundException(
        "Không tìm thấy người dùng trong phạm vi có thể liên hệ.",
      );
    const directKey = [session.user.id, targetUserId].sort().join(":");
    const row = await this.prisma.$transaction(async (transaction) => {
      const conversation = await transaction.chatConversation.upsert({
        where: { directKey },
        update: {},
        create: {
          id: `conversation-${randomUUID()}`,
          type: "DIRECT",
          directKey,
          createdById: session.user.id,
        },
      });
      const roles = await transaction.user.findMany({
        where: { id: { in: [session.user.id, targetUserId] } },
        include: { roles: { include: { role: true } } },
      });
      for (const user of roles)
        await transaction.chatConversationMember.upsert({
          where: {
            conversationId_userId: {
              conversationId: conversation.id,
              userId: user.id,
            },
          },
          update: {
            status: "ACTIVE",
            removedAt: null,
            roleSnapshot: this.primaryRole(
              user.roles.map((item) => item.role.code),
            ),
          },
          create: {
            conversationId: conversation.id,
            userId: user.id,
            roleSnapshot: this.primaryRole(
              user.roles.map((item) => item.role.code),
            ),
          },
        });
      return this.loadConversation(transaction, conversation.id);
    });
    return this.mapConversation(row, session.user.id);
  }

  /** Mở hội thoại lớp và đồng bộ thành viên theo ghi danh/phân công hiện tại. */
  async openClass(
    session: AuthenticatedSession,
    classId: string,
  ): Promise<ChatConversationView> {
    if (!(await this.canJoinClassConversation(classId, session.user.id)))
      throw new NotFoundException("Không tìm thấy lớp được phép trò chuyện.");
    const conversation = await this.prisma.chatConversation.upsert({
      where: { classId },
      update: {},
      select: { id: true },
      create: {
        id: `conversation-${randomUUID()}`,
        type: "CLASS",
        classId,
        createdById: session.user.id,
      },
    }).catch(async (error: unknown) => {
      // Hai phiên có thể cùng tạo hội thoại đầu tiên của lớp trước khi thấy bản ghi của nhau.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      const existing = await this.prisma.chatConversation.findUnique({ where: { classId }, select: { id: true } });
      if (!existing) throw error;
      return existing;
    });
    await this.syncClassMembers(conversation.id, classId);
    return this.mapConversation(
      await this.loadConversation(this.prisma, conversation.id),
      session.user.id,
    );
  }

  /** Liệt kê hội thoại của thành viên, tính chưa đọc trên server và giữ lớp đóng ở chế độ đọc. */
  async listConversations(
    session: AuthenticatedSession,
  ): Promise<ChatConversationView[]> {
    const classMemberships = await this.prisma.chatConversationMember.findMany({
      where: { userId: session.user.id, conversation: { type: "CLASS" } },
      select: {
        conversationId: true,
        conversation: { select: { classId: true } },
      },
    });
    // Đồng bộ song song theo nhóm nhỏ để hạn chế độ trễ mà không làm nghẽn pool kết nối.
    for (let offset = 0; offset < classMemberships.length; offset += 8) {
      await Promise.all(
        classMemberships.slice(offset, offset + 8).map(async (membership) => {
          if (membership.conversation.classId)
            await this.syncClassMembersThrottled(
              membership.conversationId,
              membership.conversation.classId,
            );
        }),
      );
    }
    const rows = await this.prisma.chatConversation.findMany({
      where: { members: { some: { userId: session.user.id } } },
      include: {
        class: true,
        members: { include: { user: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: messageInclude,
        },
      },
      orderBy: { updatedAt: "desc" },
    });
    const unreadFilters = rows.flatMap((row) => {
      const member = row.members.find((item) => item.userId === session.user.id);
      if (!member) return [];
      return [{
        conversationId: row.id,
        createdAt: {
          gt: member.lastReadAt ?? member.joinedAt,
          ...(member.removedAt ? { lte: member.removedAt } : {}),
        },
      }];
    });
    const unreadGroups = unreadFilters.length
      ? await this.prisma.chatMessage.groupBy({
          by: ["conversationId"],
          where: { senderId: { not: session.user.id }, OR: unreadFilters },
          _count: { _all: true },
        })
      : [];
    const unreadByConversation = new Map(
      unreadGroups.map((group) => [group.conversationId, group._count._all]),
    );
    return Promise.all(
      rows.map((row) =>
        this.mapConversation(
          row,
          session.user.id,
          unreadByConversation.get(row.id) ?? 0,
        ),
      ),
    );
  }

  /** Đọc lịch sử theo cursor; thành viên đã rời chỉ thấy tin được gửi trước thời điểm rời. */
  async listMessages(
    conversationId: string,
    session: AuthenticatedSession,
    before?: string,
    limit = 40,
  ): Promise<ChatMessagePage> {
    const membership = await this.resolveMembership(
      conversationId,
      session.user.id,
    );
    if (!Number.isFinite(limit) || !Number.isInteger(limit))
      throw new BadRequestException("Giới hạn số tin nhắn không hợp lệ.");
    const take = Math.min(Math.max(limit, 1), 100);
    if (before !== undefined && typeof before !== "string")
      throw new BadRequestException("Cursor tin nhắn không hợp lệ.");
    const separator = before?.indexOf("|") ?? -1;
    const beforeId = separator >= 0 ? before?.slice(separator + 1) : undefined;
    if (beforeId !== undefined && !/^[A-Za-z0-9_-]{1,128}$/.test(beforeId))
      throw new BadRequestException("Cursor tin nhắn không hợp lệ.");
    const beforeDate = before ? new Date(separator >= 0 ? before.slice(0, separator) : before) : undefined;
    if (beforeDate && Number.isNaN(beforeDate.getTime()))
      throw new BadRequestException("Cursor tin nhắn không hợp lệ.");
    const upperBound =
      membership.status === "REMOVED" &&
      membership.removedAt &&
      (!beforeDate || membership.removedAt < beforeDate)
        ? membership.removedAt
        : beforeDate;
    // Cursor có ID chỉ được dùng khi mốc rời nhóm không chặn các tin cùng thời điểm.
    const useIdCursor = beforeId !== undefined && beforeDate && (
      membership.status !== "REMOVED" || !membership.removedAt || beforeDate < membership.removedAt
    );
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        conversationId,
        ...(useIdCursor
          ? { OR: [{ createdAt: { lt: beforeDate } }, { createdAt: beforeDate, id: { lt: beforeId } }] }
          : { createdAt: upperBound ? { lt: upperBound } : undefined }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: take + 1,
      include: messageInclude,
    });
    const hasNext = rows.length > take;
    const page = rows.slice(0, take);
    const last = page.at(-1);
    const nextRow = hasNext ? rows[take] : undefined;
    // Chỉ thêm ID khi trang kế tiếp có tin trùng timestamp; cursor ISO cũ vẫn hợp lệ.
    const nextCursor = nextRow && last
      ? `${last.createdAt.toISOString()}${nextRow.createdAt.getTime() === last.createdAt.getTime() ? `|${last.id}` : ""}`
      : undefined;
    return {
      items: await Promise.all(
        page
          .reverse()
          .map((row) => this.mapMessageForActor(row, session.user.id)),
      ),
      nextCursor,
    };
  }

  /** Gửi tin/tệp idempotent, kiểm tra reply, mention, context và dọn object nếu transaction thất bại. */
  async sendMessage(
    conversationId: string,
    input: {
      clientMessageId: string;
      content?: string;
      replyToId?: string;
      mentionedUserIds?: string[];
      contextType?: "ASSIGNMENT" | "EXAM" | "MATERIAL";
      contextId?: string;
    },
    filesOrSession: UploadedChatFile[] | AuthenticatedSession,
    maybeSession?: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    const files = Array.isArray(filesOrSession) ? filesOrSession : [];
    const session = Array.isArray(filesOrSession)
      ? maybeSession
      : filesOrSession;
    if (!session)
      throw new BadRequestException("Phiên gửi tin nhắn không hợp lệ.");
    const membership = await this.resolveMembership(
      conversationId,
      session.user.id,
    );
<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
    await this.assertCanWrite(membership, session.user.id);
    this.validateFiles(files);
=======
    if (membership.status !== "ACTIVE")
      throw new ConflictException(
        "Bạn đã rời hội thoại và chỉ còn quyền đọc lịch sử.",
      );
    if (membership.conversation.class?.status === "CLOSED")
      throw new ConflictException(
        "Lớp đã đóng; hội thoại lớp chỉ cho phép đọc.",
      );
    await this.validateFiles(files);
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
    const content = input.content?.trim() ?? "";
    if (!content && !files.length)
      throw new BadRequestException(
        "Cần nhập nội dung hoặc đính kèm ít nhất một tệp.",
      );
    if (Boolean(input.contextType) !== Boolean(input.contextId))
      throw new BadRequestException(
        "Thẻ ngữ cảnh phải có đủ loại và mã đối tượng.",
      );
    if (
      input.replyToId &&
      !(await this.prisma.chatMessage.findFirst({
        where: { id: input.replyToId, conversationId },
      }))
    )
      throw new BadRequestException(
        "Tin nhắn được trả lời không thuộc hội thoại này.",
      );
    const existing = await this.prisma.chatMessage.findUnique({
      where: {
        senderId_clientMessageId: {
          senderId: session.user.id,
          clientMessageId: input.clientMessageId,
        },
      },
      include: messageInclude,
    });
    if (existing) {
      if (existing.conversationId !== conversationId)
        throw new ConflictException(
          "Mã gửi lại đã được dùng cho hội thoại khác.",
        );
      return this.mapMessageForActor(existing, session.user.id);
    }
    const activeMembers = await this.prisma.chatConversationMember.findMany({
      where: { conversationId, status: "ACTIVE" },
      select: { userId: true, mutedUntil: true },
    });
    const activeIds = new Set(activeMembers.map((item) => item.userId));
    const mentionedUserIds = [...new Set(input.mentionedUserIds ?? [])];
    if (mentionedUserIds.some((userId) => !activeIds.has(userId)))
      throw new BadRequestException(
        "Chỉ được nhắc thành viên đang có trong hội thoại.",
      );
    if (input.contextType && input.contextId) {
      for (const member of activeMembers)
        if (
          !(await this.canAccessContext(
            input.contextType,
            input.contextId,
            member.userId,
          ))
        )
          throw new BadRequestException(
            "Một hoặc nhiều người nhận không còn quyền xem đối tượng được đính kèm.",
          );
    }
    const stored: Array<
      UploadedChatFile & { objectKey: string; checksum: string }
    > = [];
    try {
      for (const file of files) {
        const scan = await this.antivirus.scan(file.buffer);
        if (!scan.clean)
          throw new BadRequestException(
            `Tệp ${file.originalName} không an toàn và đã bị từ chối.`,
          );
        stored.push({
          ...file,
          ...(await this.objectStorage.put(
            `chat/${conversationId}/${session.user.id}/${randomUUID()}`,
            file.buffer,
          )),
        });
      }
      const row = await this.prisma.$transaction(async (transaction) => {
        const message = await transaction.chatMessage.create({
          data: {
            id: `message-${randomUUID()}`,
            conversationId,
            senderId: session.user.id,
            clientMessageId: input.clientMessageId,
            content,
            replyToId: input.replyToId,
            contextType: input.contextType,
            contextId: input.contextId,
          },
        });
        if (stored.length)
          await transaction.chatMessageAttachment.createMany({
            data: stored.map((file) => ({
              id: `chat-file-${randomUUID()}`,
              messageId: message.id,
              objectKey: file.objectKey,
              originalName: file.originalName,
              mimeType: file.mimeType,
              sizeBytes: file.size,
              checksum: file.checksum,
            })),
          });
        if (mentionedUserIds.length)
          await transaction.chatMessageMention.createMany({
            data: mentionedUserIds.map((mentionedUserId) => ({
              messageId: message.id,
              mentionedUserId,
            })),
          });
        const recipients = activeMembers.filter(
          (item) =>
            item.userId !== session.user.id &&
            (!item.mutedUntil || item.mutedUntil <= new Date()) &&
            !this.isActivelyViewing(conversationId, item.userId),
        );
        if (recipients.length)
          await transaction.notification.createMany({
            data: recipients.map(({ userId }) => ({
              id: `notification-${randomUUID()}`,
              recipientId: userId,
              type: mentionedUserIds.includes(userId)
                ? "CHAT_MENTION"
                : "CHAT_MESSAGE",
              title: mentionedUserIds.includes(userId)
                ? `${session.user.name} đã nhắc bạn trong tin nhắn`
                : `Tin nhắn mới từ ${session.user.name}`,
              entityType: "CHAT_CONVERSATION",
              entityId: conversationId,
              dedupKey: `chat-message:${message.id}:${userId}`,
            })),
          });
        await transaction.chatConversation.update({
          where: { id: conversationId },
          data: { updatedAt: new Date() },
        });
        return transaction.chatMessage.findUniqueOrThrow({
          where: { id: message.id },
          include: messageInclude,
        });
      });
      return this.mapMessageForActor(row, session.user.id);
    } catch (error) {
      await Promise.allSettled(
        stored.map((file) => this.objectStorage.remove(file.objectKey)),
      );
      throw error;
    }
  }

  /** Đánh dấu đã đọc đến thời điểm hiện tại để đồng bộ bộ đếm giữa các thiết bị. */
  async markRead(
    conversationId: string,
    session: AuthenticatedSession,
  ): Promise<{ readAt: string }> {
    await this.resolveMembership(conversationId, session.user.id);
    const readAt = new Date();
    await this.prisma.chatConversationMember.update({
      where: {
        conversationId_userId: { conversationId, userId: session.user.id },
      },
      data: { lastReadAt: readAt },
    });
    return { readAt: readAt.toISOString() };
  }

  /** Phát tin mới hoặc vừa sửa/thu hồi/thả cảm xúc qua SSE, kèm sự kiện "read" khi người kia đã xem. */
  watchMessages(
    conversationId: string,
    session: AuthenticatedSession,
<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
  ): Observable<MessageEvent> {
    const viewerKey = `${conversationId}:${session.user.id}`;
    const state = { cursor: new Date(), peerReadAt: "" };
    const seen = new Set<string>();
    return defer(async () => {
      await this.resolveMembership(conversationId, session.user.id);
      this.activeViewers.set(viewerKey, Date.now());
      return true;
    }).pipe(
      mergeMap(() => interval(2_000)),
      concatMap(() =>
        from(
          Promise.all([
            this.pollMessages(conversationId, session.user.id, state, seen),
            this.peerLastReadAt(conversationId, session.user.id),
          ]),
        ),
      ),
      mergeMap(([messages, peerReadAt]) => {
        this.activeViewers.set(viewerKey, Date.now());
        const events: MessageEvent[] = messages.map((message) => ({
          data: message,
        }));
        if (peerReadAt && peerReadAt !== state.peerReadAt) {
          state.peerReadAt = peerReadAt;
          events.push({ type: "read", data: { readAt: peerReadAt } });
        }
        return from(events);
      }),
      finalize(() => this.activeViewers.delete(viewerKey)),
    );
=======
    lastEventId?: string,
  ): Observable<{ data: ChatMessageView; id: string }> {
    return defer(() => {
      const viewerKey = `${conversationId}:${session.user.id}`;
      const viewerId = Symbol();
      let active = true;
      // Đọc lại một cửa sổ ngắn khi kết nối mới; EventSource dùng ID để tiếp tục chính xác khi reconnect.
      let cursor: ChatStreamCursor = { createdAt: new Date(Date.now() - 10_000), id: "" };

      // Ghi nhận heartbeat riêng cho từng kết nối SSE cùng mở một hội thoại.
      const refreshViewer = (): void => {
        const viewers = this.activeViewers.get(viewerKey) ?? new Map<symbol, number>();
        viewers.set(viewerId, Date.now());
        this.activeViewers.set(viewerKey, viewers);
      };

      return defer(async () => {
        await this.resolveMembership(conversationId, session.user.id);
        if (lastEventId && lastEventId.length <= 191) {
          const resumedMessage = await this.prisma.chatMessage.findFirst({
            where: { id: lastEventId, conversationId },
            select: { id: true, createdAt: true },
          });
          if (resumedMessage) cursor = { createdAt: resumedMessage.createdAt, id: resumedMessage.id };
        }
        if (active) refreshViewer();
        return true;
      }).pipe(
        mergeMap(() => interval(2_000)),
        concatMap(() =>
          from(this.pollMessages(conversationId, session.user.id, cursor)),
        ),
        mergeMap((messages) => {
          refreshViewer();
          if (messages.length) {
            const lastMessage = messages[messages.length - 1]!;
            cursor = { createdAt: new Date(lastMessage.createdAt), id: lastMessage.id };
          }
          return from(messages.map((message) => ({ data: message, id: message.id })));
        }),
        finalize(() => {
          active = false;
          const viewers = this.activeViewers.get(viewerKey);
          viewers?.delete(viewerId);
          if (viewers?.size === 0) this.activeViewers.delete(viewerKey);
        }),
      );
    });
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
  }

  /** Mốc đã đọc của người còn lại trong chat riêng, dùng để hiện "Đã xem". */
  private async peerLastReadAt(
    conversationId: string,
    userId: string,
  ): Promise<string | undefined> {
    const peer = await this.prisma.chatConversationMember.findFirst({
      where: {
        conversationId,
        userId: { not: userId },
        conversation: { type: "DIRECT" },
      },
      select: { lastReadAt: true },
    });
    return peer?.lastReadAt?.toISOString();
  }

  /** Sửa nội dung tin của chính mình; tệp đính kèm và người được nhắc giữ nguyên. */
  async editMessage(
    messageId: string,
    rawContent: string,
    session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    const message = await this.ownMessageForChange(messageId, session);
    const content = rawContent.trim();
    if (!content && !message.attachments.length)
      throw new BadRequestException("Cần nhập nội dung tin nhắn.");
    if (content === message.content)
      return this.mapMessageForActor(message, session.user.id);
    const row = await this.prisma.chatMessage.update({
      where: { id: messageId },
      data: { content, editedAt: new Date() },
      include: messageInclude,
    });
    return this.mapMessageForActor(row, session.user.id);
  }

  /** Thu hồi tin của chính mình: ẩn với mọi người nhưng vẫn lưu để quản lý xử lý báo cáo. */
  async recallMessage(
    messageId: string,
    session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    await this.ownMessageForChange(messageId, session);
    const row = await this.prisma.chatMessage.update({
      where: { id: messageId },
      data: { deletedAt: new Date(), deletedById: session.user.id },
      include: messageInclude,
    });
    return this.mapMessageForActor(row, session.user.id);
  }

  /** Bật hoặc tắt một biểu tượng cảm xúc của người dùng trên tin nhắn. */
  async toggleReaction(
    messageId: string,
    emoji: string,
    session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    if (!(CHAT_REACTIONS as readonly string[]).includes(emoji))
      throw new BadRequestException("Biểu tượng cảm xúc không được hỗ trợ.");
    const message = await this.prisma.chatMessage.findUnique({
      where: { id: messageId },
    });
    if (!message || message.deletedAt)
      throw new NotFoundException("Không tìm thấy tin nhắn.");
    const membership = await this.resolveMembership(
      message.conversationId,
      session.user.id,
    );
    await this.assertCanWrite(membership, session.user.id);
    const userId = session.user.id;
    const row = await this.prisma.$transaction(async (transaction) => {
      const removed = await transaction.chatMessageReaction.deleteMany({
        where: { messageId, userId, emoji },
      });
      if (!removed.count)
        await transaction.chatMessageReaction.createMany({
          data: [{ messageId, userId, emoji }],
          skipDuplicates: true,
        });
      // Đổi updated_at để luồng SSE phát lại tin cho những người đang xem.
      return transaction.chatMessage.update({
        where: { id: messageId },
        data: { updatedAt: new Date() },
        include: messageInclude,
      });
    });
    return this.mapMessageForActor(row, userId);
  }

  /** Mốc cập nhật mới nhất của các hội thoại, để giao diện biết khi nào cần tải lại danh sách. */
  async latestConversationUpdate(
    session: AuthenticatedSession,
  ): Promise<{ latestUpdatedAt?: string }> {
    const result = await this.prisma.chatConversation.aggregate({
      where: { members: { some: { userId: session.user.id } } },
      _max: { updatedAt: true },
    });
    return { latestUpdatedAt: result._max.updatedAt?.toISOString() };
  }

  /** Hàng báo cáo tin nhắn cho quản lý: đang chờ (cũ nhất trước) hoặc đã xử lý (mới nhất trước). */
  async listReports(
    view: "OPEN" | "DONE",
  ): Promise<ChatReportView[]> {
    const rows = await this.prisma.chatMessageReport.findMany({
      where: {
        status:
          view === "OPEN"
            ? { in: ["OPEN", "APPEALED"] }
            : { in: ["RESOLVED", "DISMISSED", "RESTORED"] },
      },
      orderBy: { createdAt: view === "OPEN" ? "asc" : "desc" },
      take: 100,
      include: {
        message: {
          include: {
            sender: true,
            attachments: true,
            conversation: {
              include: { class: true, members: { include: { user: true } } },
            },
          },
        },
      },
    });
    const reporters = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: [...new Set(rows.map((row) => row.reporterId))] } },
          select: { id: true, displayName: true },
        })
      ).map((user) => [user.id, user.displayName]),
    );
    // Một kháng nghị áp cho mọi báo cáo của cùng tin, nên chỉ hiện một dòng mỗi tin.
    const appealedMessages = new Set<string>();
    const visibleRows = rows.filter((row) => {
      if (row.status !== "APPEALED") return true;
      if (appealedMessages.has(row.messageId)) return false;
      appealedMessages.add(row.messageId);
      return true;
    });
    return visibleRows.map((row) => {
      const conversation = row.message.conversation;
      return {
        id: row.id,
        status: row.status as ChatReportView["status"],
        reason: row.reason,
        reporterName: reporters.get(row.reporterId) ?? row.reporterId,
        createdAt: row.createdAt.toISOString(),
        resolution: row.resolution ?? undefined,
        resolvedAt: row.resolvedAt?.toISOString(),
        appeal: row.appealedAt
          ? {
              reason: row.appealReason ?? "",
              appealedAt: row.appealedAt.toISOString(),
              resolution: row.appealResolution ?? undefined,
              resolvedAt: row.appealResolvedAt?.toISOString(),
            }
          : undefined,
        conversationType: conversation.type,
        conversationTitle:
          conversation.type === "CLASS"
            ? (conversation.class?.name ?? conversation.id)
            : conversation.members.map((member) => member.user.displayName).join(" – "),
        message: {
          id: row.message.id,
          senderName: row.message.sender.displayName,
          // Quản lý luôn thấy nội dung gốc, kể cả khi người gửi đã thu hồi.
          content: row.message.content,
          attachmentNames: row.message.attachments.map((item) => item.originalName),
          createdAt: row.message.createdAt.toISOString(),
          recalled: Boolean(row.message.deletedAt),
        },
      };
    });
  }

  /** Quản lý kết luận báo cáo: thu hồi tin vi phạm (đóng mọi báo cáo của tin đó) hoặc bỏ qua. */
  async resolveReport(
    reportId: string,
    action: "RECALL" | "DISMISS",
    rawNote: string | undefined,
    session: AuthenticatedSession,
  ): Promise<{ id: string; status: string }> {
    const report = await this.prisma.chatMessageReport.findUnique({
      where: { id: reportId },
      include: { message: true },
    });
    if (!report) throw new NotFoundException("Không tìm thấy báo cáo tin nhắn.");
    if (report.status !== "OPEN")
      throw new ConflictException("Báo cáo này đã được xử lý.");
    const resolution = rawNote?.trim() || undefined;
    // Người gửi được báo lý do khi tin của họ bị thu hồi, nên lý do là bắt buộc.
    if (action === "RECALL" && (resolution?.length ?? 0) < 3)
      throw new BadRequestException(
        "Cần ghi lý do thu hồi (ít nhất 3 ký tự) để báo cho người gửi.",
      );
    const resolvedAt = new Date();
    const status = action === "RECALL" ? "RESOLVED" : "DISMISSED";
    await this.prisma.$transaction(async (transaction) => {
      const affected = await transaction.chatMessageReport.findMany({
        where:
          action === "RECALL"
            ? { messageId: report.messageId, status: "OPEN" }
            : { id: reportId, status: "OPEN" },
        select: { id: true, reporterId: true },
      });
      if (!affected.length)
        throw new ConflictException("Báo cáo này đã được xử lý.");
      if (action === "RECALL" && !report.message.deletedAt) {
        await transaction.chatMessage.update({
          where: { id: report.messageId },
          data: { deletedAt: resolvedAt, deletedById: session.user.id },
        });
        await transaction.notification.create({
          data: {
            id: `notification-${randomUUID()}`,
            recipientId: report.message.senderId,
            type: "CHAT_MESSAGE_RECALLED",
            title: withReason(
              "Tin nhắn của bạn đã bị quản lý thu hồi, bạn có thể kháng nghị ngay trong cuộc trò chuyện.",
              resolution ?? "",
            ),
            entityType: "CHAT_CONVERSATION",
            entityId: report.message.conversationId,
            dedupKey: `chat-recall:${report.messageId}`,
          },
        });
      }
      await transaction.chatMessageReport.updateMany({
        where: { id: { in: affected.map((item) => item.id) } },
        data: { status, resolvedById: session.user.id, resolvedAt, resolution },
      });
      await transaction.notification.createMany({
        data: affected.map((item) => ({
          id: `notification-${randomUUID()}`,
          recipientId: item.reporterId,
          type: "CHAT_REPORT_RESOLVED",
          title:
            action === "RECALL"
              ? "Báo cáo tin nhắn của bạn đã được xử lý: tin nhắn đã bị thu hồi."
              : "Báo cáo tin nhắn của bạn đã được xem xét: không có vi phạm.",
          entityType: "CHAT_CONVERSATION",
          entityId: report.message.conversationId,
          dedupKey: `chat-report-resolved:${item.id}`,
        })),
        skipDuplicates: true,
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: action === "RECALL" ? "CHAT_MESSAGE_RECALLED_BY_MODERATOR" : "CHAT_REPORT_DISMISSED",
          entityType: "CHAT_MESSAGE",
          entityId: report.messageId,
          context: { reportIds: affected.map((item) => item.id), resolution },
        },
      });
    });
    return { id: reportId, status };
  }

  /** Người gửi kháng nghị một lần cho tin bị quản lý thu hồi; hồ sơ quay lại hàng chờ của quản lý. */
  async appealRecall(
    messageId: string,
    rawReason: string,
    session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    const reason = rawReason.trim();
    if (reason.length < 10)
      throw new BadRequestException("Lý do kháng nghị phải có ít nhất 10 ký tự.");
    const message = await this.prisma.chatMessage.findFirst({
      where: { id: messageId, senderId: session.user.id },
      include: messageInclude,
    });
    if (!message) throw new NotFoundException("Không tìm thấy tin nhắn.");
    if (
      !message.deletedAt ||
      !message.deletedById ||
      message.deletedById === message.senderId
    )
      throw new ConflictException(
        "Chỉ tin nhắn bị quản lý thu hồi mới có thể kháng nghị.",
      );
    await this.prisma.$transaction(async (transaction) => {
      if (
        await transaction.chatMessageReport.count({
          where: { messageId, appealedAt: { not: null } },
        })
      )
        throw new ConflictException("Bạn đã kháng nghị tin nhắn này.");
      const { count } = await transaction.chatMessageReport.updateMany({
        where: { messageId, status: "RESOLVED", appealedAt: null },
        data: { status: "APPEALED", appealReason: reason, appealedAt: new Date() },
      });
      if (!count)
        throw new ConflictException(
          "Chỉ tin nhắn bị quản lý thu hồi mới có thể kháng nghị.",
        );
      // Cùng thứ tự với hàng chờ để liên kết trong thông báo trỏ đúng dòng đang hiển thị.
      const report = await transaction.chatMessageReport.findFirstOrThrow({
        where: { messageId, status: "APPEALED" },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      const managerIds = await userIdsForRole(transaction, "CENTER_MANAGER");
      await transaction.notification.createMany({
        data: managerIds.map((recipientId) => ({
          id: `notification-${randomUUID()}`,
          recipientId,
          type: "CHAT_RECALL_APPEALED",
          title: "Có kháng nghị tin nhắn bị thu hồi cần xem lại",
          entityType: "CHAT_REPORT",
          entityId: report.id,
          dedupKey: `chat-appeal:${messageId}:${recipientId}`,
        })),
        skipDuplicates: true,
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "CHAT_RECALL_APPEALED",
          entityType: "CHAT_MESSAGE",
          entityId: messageId,
          context: { reason },
        },
      });
    });
    return this.mapMessageForActor(message, session.user.id);
  }

  /** Quản lý kết luận kháng nghị: khôi phục tin nhắn hoặc giữ nguyên thu hồi, báo lại cho người gửi. */
  async resolveAppeal(
    reportId: string,
    action: "RESTORE" | "UPHOLD",
    rawNote: string | undefined,
    session: AuthenticatedSession,
  ): Promise<{ id: string; status: string }> {
    const note = rawNote?.trim() ?? "";
    if (note.length < 3)
      throw new BadRequestException(
        "Cần ghi kết luận kháng nghị (ít nhất 3 ký tự).",
      );
    const report = await this.prisma.chatMessageReport.findUnique({
      where: { id: reportId },
      include: { message: true },
    });
    if (!report) throw new NotFoundException("Không tìm thấy báo cáo tin nhắn.");
    if (report.status !== "APPEALED")
      throw new ConflictException("Kháng nghị này đã được xử lý.");
    const status = action === "RESTORE" ? "RESTORED" : "RESOLVED";
    await this.prisma.$transaction(async (transaction) => {
      const { count } = await transaction.chatMessageReport.updateMany({
        where: { messageId: report.messageId, status: "APPEALED" },
        data: {
          status,
          appealResolution: note,
          appealResolvedById: session.user.id,
          appealResolvedAt: new Date(),
        },
      });
      if (!count) throw new ConflictException("Kháng nghị này đã được xử lý.");
      // Bỏ dấu thu hồi; updatedAt đổi nên luồng tin nhắn đang mở sẽ hiện lại tin.
      if (action === "RESTORE")
        await transaction.chatMessage.update({
          where: { id: report.messageId },
          data: { deletedAt: null, deletedById: null },
        });
      await transaction.notification.create({
        data: {
          id: `notification-${randomUUID()}`,
          recipientId: report.message.senderId,
          type: "CHAT_RECALL_APPEAL_RESOLVED",
          title: withReason(
            action === "RESTORE"
              ? "Kháng nghị được chấp nhận: tin nhắn của bạn đã được khôi phục."
              : "Kháng nghị không được chấp nhận: tin nhắn vẫn bị thu hồi.",
            note,
          ),
          entityType: "CHAT_CONVERSATION",
          entityId: report.message.conversationId,
          dedupKey: `chat-appeal-resolved:${report.messageId}`,
        },
      });
      await transaction.auditLog.create({
        data: {
          actorId: session.user.id,
          action:
            action === "RESTORE"
              ? "CHAT_MESSAGE_RESTORED_BY_MODERATOR"
              : "CHAT_RECALL_UPHELD",
          entityType: "CHAT_MESSAGE",
          entityId: report.messageId,
          context: { reportId, note },
        },
      });
    });
    return { id: reportId, status };
  }

  /** Trạng thái kháng nghị của tin bị quản lý thu hồi, chỉ người gửi mới thấy. */
  private async recallAppealState(
    messageId: string,
  ): Promise<NonNullable<ChatMessageView["appeal"]>> {
    const report = await this.prisma.chatMessageReport.findFirst({
      where: { messageId, appealedAt: { not: null } },
      select: { appealResolvedAt: true },
    });
    if (!report) return "AVAILABLE";
    return report.appealResolvedAt ? "DONE" : "PENDING";
  }

  /** Tìm tối đa 100 tin trong phạm vi lịch sử người dùng còn được phép đọc. */
  async searchMessages(
    conversationId: string,
    rawQuery: string,
    session: AuthenticatedSession,
  ): Promise<ChatMessageView[]> {
    const membership = await this.resolveMembership(
      conversationId,
      session.user.id,
    );
    if (typeof rawQuery !== "string")
      throw new BadRequestException("Từ khóa tìm tin cần ít nhất 2 ký tự.");
    const query = rawQuery.trim();
    if (query.length < 2)
      throw new BadRequestException("Từ khóa tìm tin cần ít nhất 2 ký tự.");
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        conversationId,
        deletedAt: null,
        content: { contains: query, mode: "insensitive" },
        ...(membership.removedAt
          ? { createdAt: { lte: membership.removedAt } }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: messageInclude,
    });
    return Promise.all(
      rows.map((row) => this.mapMessageForActor(row, session.user.id)),
    );
  }

  /** Ghi thời hạn tắt thông báo của riêng thành viên hoặc xóa thời hạn để bật lại. */
  async muteConversation(
    conversationId: string,
    mutedUntilInput: string | undefined,
    session: AuthenticatedSession,
  ): Promise<{ mutedUntil?: string }> {
    await this.resolveMembership(conversationId, session.user.id);
    const mutedUntil = mutedUntilInput ? new Date(mutedUntilInput) : null;
    if (
      mutedUntil &&
      (Number.isNaN(mutedUntil.getTime()) || mutedUntil <= new Date())
    )
      throw new BadRequestException("Thời hạn tắt thông báo phải ở tương lai.");
    await this.prisma.chatConversationMember.update({
      where: {
        conversationId_userId: { conversationId, userId: session.user.id },
      },
      data: { mutedUntil },
    });
    return { mutedUntil: mutedUntil?.toISOString() };
  }

<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
  /** Ghi nhận báo cáo tin nhắn một lần cho mỗi người và lưu audit để kiểm duyệt. */
  async reportMessage(
    messageId: string,
    rawReason: string,
    session: AuthenticatedSession,
  ): Promise<{ id: string; status: string }> {
    const message = await this.prisma.chatMessage.findUnique({
      where: { id: messageId },
    });
    if (!message) throw new NotFoundException("Không tìm thấy tin nhắn.");
    const membership = await this.resolveMembership(
      message.conversationId,
      session.user.id,
    );
    if (membership.removedAt && message.createdAt > membership.removedAt)
      throw new NotFoundException(
        "Không tìm thấy tin nhắn trong phạm vi truy cập.",
      );
    if (message.senderId === session.user.id)
      throw new BadRequestException(
        "Không thể báo cáo tin nhắn của chính mình.",
      );
    if (message.deletedAt)
      throw new ConflictException("Tin nhắn đã được thu hồi.");
    const reason = rawReason.trim();
    const previous = await this.prisma.chatMessageReport.findUnique({
      where: {
        messageId_reporterId: { messageId, reporterId: session.user.id },
      },
      select: { status: true },
    });
    const row = await this.prisma.chatMessageReport.upsert({
      where: {
        messageId_reporterId: { messageId, reporterId: session.user.id },
      },
      update: { reason, status: "OPEN" },
      create: {
        id: `chat-report-${randomUUID()}`,
        messageId,
        reporterId: session.user.id,
        reason,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId: session.user.id,
        action: "CHAT_MESSAGE_REPORTED",
        entityType: "CHAT_MESSAGE",
        entityId: messageId,
        context: { reportId: row.id },
      },
    });
    // Báo quản lý khi báo cáo mới mở; gửi lại báo cáo đang chờ thì không báo lặp.
    if (previous?.status !== "OPEN") {
      const managerIds = await userIdsForRole(this.prisma, "CENTER_MANAGER");
      await this.prisma.notification.createMany({
        data: managerIds.map((recipientId) => ({
          id: `notification-${randomUUID()}`,
          recipientId,
          type: "CHAT_REPORT_CREATED",
          title: "Có báo cáo tin nhắn mới cần xử lý",
          entityType: "CHAT_REPORT",
          entityId: row.id,
          dedupKey: `chat-report:${row.id}:${randomUUID()}:${recipientId}`,
        })),
        skipDuplicates: true,
      });
    }
    return { id: row.id, status: row.status };
  }

  /** Chặn liên hệ riêng với một người dùng nhưng không thay đổi quyền xem nhóm lớp. */
  async blockUser(
    userId: string,
    rawReason: string | undefined,
    session: AuthenticatedSession,
  ): Promise<{ blockedUserId: string }> {
    if (userId === session.user.id)
      throw new BadRequestException("Không thể tự chặn chính mình.");
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) throw new NotFoundException("Không tìm thấy người dùng.");
    await this.prisma.userBlock.upsert({
      where: {
        blockerId_blockedId: { blockerId: session.user.id, blockedId: userId },
      },
      update: { reason: rawReason?.trim() },
      create: {
        blockerId: session.user.id,
        blockedId: userId,
        reason: rawReason?.trim(),
      },
    });
    return { blockedUserId: userId };
  }

  /** Bỏ chặn liên hệ riêng do chính người dùng đã tạo. */
  async unblockUser(
    userId: string,
    session: AuthenticatedSession,
  ): Promise<{ unblockedUserId: string }> {
    await this.prisma.userBlock.deleteMany({
      where: { blockerId: session.user.id, blockedId: userId },
    });
    return { unblockedUserId: userId };
  }

=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
  /** Đọc tệp chat sau khi đối chiếu membership, thời điểm rời nhóm và metadata tin. */
  async readAttachment(
    messageId: string,
    attachmentId: string,
    session: AuthenticatedSession,
  ): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
    const attachment = await this.prisma.chatMessageAttachment.findFirst({
      where: { id: attachmentId, messageId },
      include: { message: true },
    });
    if (!attachment || attachment.message.deletedAt)
      throw new NotFoundException("Không tìm thấy tệp chat.");
    const membership = await this.resolveMembership(
      attachment.message.conversationId,
      session.user.id,
    );
    if (
      membership.removedAt &&
      attachment.message.createdAt > membership.removedAt
    )
      throw new NotFoundException(
        "Không tìm thấy tệp chat trong phạm vi truy cập.",
      );
    return {
      buffer: await this.objectStorage.get(attachment.objectKey),
      fileName: attachment.originalName,
      mimeType: attachment.mimeType,
    };
  }

  /** Nạp lớp chung kèm hồ sơ công khai tối thiểu dùng cho danh bạ. */
  private accessibleDirectoryClasses(
    session: AuthenticatedSession,
  ): Promise<DirectoryClassRow[]> {
    // Quản trị và quản lý đã có danh sách tài khoản toàn hệ thống, không cần nạp toàn bộ lớp.
    if (session.roleCode === "CENTER_MANAGER" || session.roleCode === "SYSTEM_ADMIN") return Promise.resolve([]);
    return this.prisma.learningClass.findMany({
      where: {
        OR: [
          { instructors: { some: { instructorId: session.user.id } } },
          { enrollments: { some: { learnerId: session.user.id, status: "ACTIVE" } } },
        ],
      },
      include: {
        instructors: {
          include: {
            instructor: { include: { roles: { include: { role: true } } } },
          },
        },
        enrollments: {
          where: { status: "ACTIVE" },
          include: {
            learner: { include: { roles: { include: { role: true } } } },
          },
        },
      },
    });
  }

  /** Kiểm tra user đang là giảng viên hoặc học viên hoạt động của lớp. */
  private async canJoinClassConversation(
    classId: string,
    userId: string,
  ): Promise<boolean> {
    return Boolean(
      await this.prisma.learningClass.findFirst({
        where: {
          id: classId,
          OR: [
            { instructors: { some: { instructorId: userId } } },
            { enrollments: { some: { learnerId: userId, status: "ACTIVE" } } },
          ],
        },
        select: { id: true },
      }),
    );
  }

  /** Đồng bộ membership nhóm lớp; người rời giữ lịch sử nhưng không nhận/gửi tin mới. */
  private async syncClassMembers(
    conversationId: string,
    classId: string,
  ): Promise<void> {
    const classItem = await this.prisma.learningClass.findUnique({
      where: { id: classId },
      include: {
        instructors: {
          include: {
            instructor: { include: { roles: { include: { role: true } } } },
          },
        },
        enrollments: {
          where: { status: "ACTIVE" },
          include: {
            learner: { include: { roles: { include: { role: true } } } },
          },
        },
      },
    });
    if (!classItem) return;
    const members = [
      ...classItem.instructors.map((item) => item.instructor),
      ...classItem.enrollments.map((item) => item.learner),
    ];
    const desiredRoles = new Map<string, string>();
    for (const user of members)
      desiredRoles.set(user.id, this.primaryRole(user.roles.map((item) => item.role.code)));
    const activeIds = [...desiredRoles.keys()];
    const existing = await this.prisma.chatConversationMember.findMany({
      where: { conversationId },
      select: { userId: true, status: true, removedAt: true, roleSnapshot: true },
    });
    const currentById = new Map(existing.map((member) => [member.userId, member]));
    const hasRemovedMembers = existing.some(
      (member) => member.status === "ACTIVE" && !desiredRoles.has(member.userId),
    );
    const changedMembers = [...desiredRoles].filter(([userId, roleSnapshot]) => {
      const member = currentById.get(userId);
      return !member || member.status !== "ACTIVE" || member.removedAt !== null || member.roleSnapshot !== roleSnapshot;
    });
    if (!hasRemovedMembers && changedMembers.length === 0) return;

    await this.prisma.$transaction(async (transaction) => {
      if (hasRemovedMembers)
        await transaction.chatConversationMember.updateMany({
          where: {
            conversationId,
            status: "ACTIVE",
            userId: { notIn: activeIds },
          },
          data: { status: "REMOVED", removedAt: new Date() },
        });
      for (const [userId, roleSnapshot] of changedMembers)
        await transaction.chatConversationMember.upsert({
          where: { conversationId_userId: { conversationId, userId } },
          update: {
            status: "ACTIVE",
            removedAt: null,
            roleSnapshot,
          },
          create: {
            conversationId,
            userId,
            roleSnapshot,
          },
        });
    });
  }

  /**
   * Đồng bộ membership lớp cho đường đọc lặp lại (poll SSE, danh sách hội thoại).
   * Gộp các lượt gọi đồng thời và bỏ qua nếu vừa đồng bộ trong CLASS_SYNC_TTL_MS, nên một lớp 500 học viên
   * không bị nạp lại mỗi 2 giây cho từng kết nối. Thao tác ghi vẫn gọi syncClassMembers trực tiếp.
   */
  private async syncClassMembersThrottled(conversationId: string, classId: string): Promise<void> {
    const state = this.classSyncState.get(conversationId);
    if (state?.pending) return state.pending;
    if (state && Date.now() - state.syncedAt < ChatService.CLASS_SYNC_TTL_MS) return;
    const pending = this.syncClassMembers(conversationId, classId).then(
      () => { this.classSyncState.set(conversationId, { syncedAt: Date.now() }); },
      (error: unknown) => {
        // Lỗi không được ghi nhận là đã đồng bộ để lượt sau thử lại ngay.
        if (state) this.classSyncState.set(conversationId, state);
        else this.classSyncState.delete(conversationId);
        throw error;
      },
    );
    this.classSyncState.set(conversationId, { syncedAt: state?.syncedAt ?? 0, pending });
    return pending;
  }

  /**
   * Nạp membership cùng trạng thái lớp và đồng bộ trước khi cấp quyền.
   * `throttledSync` chỉ dùng cho đường đọc lặp lại; mọi thao tác ghi luôn đồng bộ mới nhất.
   */
  private async resolveMembership(
    conversationId: string,
    userId: string,
    throttledSync = false,
  ): Promise<ConversationMembershipRow> {
    const conversation = await this.prisma.chatConversation.findUnique({
      where: { id: conversationId },
      select: { classId: true },
    });
    if (!conversation) throw new NotFoundException("Không tìm thấy hội thoại.");
    if (conversation.classId)
      await (throttledSync
        ? this.syncClassMembersThrottled(conversationId, conversation.classId)
        : this.syncClassMembers(conversationId, conversation.classId));
    const membership = await this.prisma.chatConversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      include: { conversation: { include: { class: true } } },
    });
    if (!membership)
      throw new NotFoundException(
        "Không tìm thấy hội thoại trong phạm vi truy cập.",
      );
    return membership;
  }

  /** Nạp đầy đủ dữ liệu cần ánh xạ một hội thoại. */
  private loadConversation(
    database: PrismaService | Prisma.TransactionClient,
    conversationId: string,
  ): Promise<ConversationRow> {
    return database.chatConversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        class: true,
        members: { include: { user: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: messageInclude,
        },
      },
    });
  }

<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
  /** Đếm tin mới hơn mốc đã đọc, không tính tin do chính người dùng gửi. */
  private async unreadCount(
    conversationId: string,
    userId: string,
  ): Promise<number> {
    const member = await this.prisma.chatConversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!member) return 0;
    return this.prisma.chatMessage.count({
      where: {
        conversationId,
        senderId: { not: userId },
        deletedAt: null,
        createdAt: {
          gt: member.lastReadAt ?? member.joinedAt,
          ...(member.removedAt ? { lte: member.removedAt } : {}),
        },
      },
    });
  }

  /** Đọc các tin mới hoặc vừa đổi sau cursor, loại trùng ở ranh giới timestamp và giữ quyền lịch sử. */
  private async pollMessages(
    conversationId: string,
    actorId: string,
    state: { cursor: Date },
    seen: Set<string>,
=======
  /** Đọc tuần tự theo timestamp và ID để không bỏ sót tin cùng thời điểm khi quá 100 bản ghi. */
  private async pollMessages(
    conversationId: string,
    actorId: string,
    cursor: ChatStreamCursor,
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
  ): Promise<ChatMessageView[]> {
    // Nhịp poll 2 giây dùng đồng bộ có TTL; người bị gỡ khỏi lớp mất quyền đọc tin mới sau tối đa CLASS_SYNC_TTL_MS.
    const membership = await this.resolveMembership(conversationId, actorId, true);
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        conversationId,
<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
        updatedAt: { gte: state.cursor },
        ...(membership.removedAt
          ? { createdAt: { lte: membership.removedAt } }
          : {}),
=======
        OR: [
          { createdAt: { gt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { gt: cursor.id } },
        ],
        ...(membership.removedAt ? { createdAt: { lte: membership.removedAt } } : {}),
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
      },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: 100,
      include: messageInclude,
    });
<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
    // Khóa theo cả thời điểm cập nhật để một tin được phát lại mỗi khi nó đổi.
    const fresh = rows.filter(
      (row) => !seen.has(`${row.id}@${row.updatedAt.toISOString()}`),
    );
    for (const row of fresh) seen.add(`${row.id}@${row.updatedAt.toISOString()}`);
    if (seen.size > 500) {
      const keep = fresh.map((row) => `${row.id}@${row.updatedAt.toISOString()}`);
      seen.clear();
      for (const key of keep) seen.add(key);
    }
    const last = rows[rows.length - 1];
    if (last) state.cursor = last.updatedAt;
=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
    return Promise.all(
      rows.map((row) => this.mapMessageForActor(row, actorId)),
    );
  }

  /** Lấy tin của chính người dùng để sửa/thu hồi, kèm kiểm tra quyền ghi của hội thoại. */
  private async ownMessageForChange(
    messageId: string,
    session: AuthenticatedSession,
  ): Promise<MessageRow> {
    const message = await this.prisma.chatMessage.findUnique({
      where: { id: messageId },
      include: messageInclude,
    });
    if (!message) throw new NotFoundException("Không tìm thấy tin nhắn.");
    if (message.senderId !== session.user.id)
      throw new ForbiddenException(
        "Chỉ người gửi mới sửa hoặc thu hồi được tin nhắn này.",
      );
    if (message.deletedAt)
      throw new ConflictException("Tin nhắn đã được thu hồi.");
    const membership = await this.resolveMembership(
      message.conversationId,
      session.user.id,
    );
    await this.assertCanWrite(membership, session.user.id);
    return message;
  }

  /** Chặn thao tác ghi khi đã rời hội thoại, lớp đã đóng hoặc liên hệ riêng bị chặn. */
  private async assertCanWrite(
    membership: ConversationMembershipRow,
    userId: string,
  ): Promise<void> {
    if (membership.status !== "ACTIVE")
      throw new ConflictException(
        "Bạn đã rời hội thoại và chỉ còn quyền đọc lịch sử.",
      );
    if (membership.conversation.class?.status === "CLOSED")
      throw new ConflictException(
        "Lớp đã đóng; hội thoại lớp chỉ cho phép đọc.",
      );
    if (membership.conversation.type === "DIRECT") {
      const other = await this.prisma.chatConversationMember.findFirst({
        where: {
          conversationId: membership.conversationId,
          userId: { not: userId },
        },
        select: { userId: true },
      });
      if (other && (await this.isBlockedPair(userId, other.userId)))
        throw new ConflictException(
          "Không thể gửi tin vì một trong hai tài khoản đã chặn liên hệ riêng.",
        );
    }
  }

  /** Xác định người nhận còn giữ luồng SSE sống trong khoảng heartbeat an toàn. */
  private isActivelyViewing(conversationId: string, userId: string): boolean {
    const viewers = this.activeViewers.get(`${conversationId}:${userId}`);
    return [...(viewers?.values() ?? [])].some(
      (lastSeen) => Date.now() - lastSeen < 10_000,
    );
  }

  /** Ánh xạ hội thoại sang hợp đồng UI và không lộ trường nội bộ. */
  private async mapConversation(
    row: ConversationRow,
    actorId: string,
    unreadCount = 0,
  ): Promise<ChatConversationView> {
    const actor = row.members.find((member) => member.userId === actorId);
    const other = row.members.find((member) => member.userId !== actorId);
    return {
      id: row.id,
      type: row.type,
      classId: row.classId ?? undefined,
      title:
        row.type === "CLASS"
          ? (row.class?.name ?? "Hội thoại lớp")
          : (other?.user.displayName ?? "Hội thoại"),
      members: row.members.map((member) => ({
        userId: member.userId,
        displayName: member.user.displayName,
        avatarUrl: this.avatarUrl(member.user),
        roleCode: member.roleSnapshot,
        status: member.status,
      })),
      lastMessage: row.messages[0]
        ? await this.mapMessageForActor(row.messages[0], actorId)
        : undefined,
      unreadCount,
      readOnly: actor?.status === "REMOVED" || row.class?.status === "CLOSED",
      mutedUntil: actor?.mutedUntil?.toISOString(),
      peerLastReadAt:
        row.type === "DIRECT" ? other?.lastReadAt?.toISOString() : undefined,
      blockedByMe:
        row.type === "DIRECT" && other
          ? Boolean(
              await this.prisma.userBlock.count({
                where: { blockerId: actorId, blockedId: other.userId },
              }),
            )
          : undefined,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Ánh xạ tin nhắn và chỉ trả thẻ ngữ cảnh khi người đọc còn quyền đối tượng. */
  private async mapMessageForActor(
    row: MessageRow,
    actorId: string,
  ): Promise<ChatMessageView> {
    if (row.deletedAt) {
      const byModerator = Boolean(
        row.deletedById && row.deletedById !== row.senderId,
      );
      return {
        id: row.id,
        conversationId: row.conversationId,
        senderId: row.senderId,
        senderName: row.sender.displayName,
        clientMessageId: row.clientMessageId,
        content: "",
        attachments: [],
        mentionedUserIds: [],
        reactions: [],
        recalled: byModerator ? "MODERATOR" : "SENDER",
        appeal:
          byModerator && row.senderId === actorId
            ? await this.recallAppealState(row.id)
            : undefined,
        createdAt: row.createdAt.toISOString(),
      };
    }
    const reactions = new Map<string, { count: number; mine: boolean }>();
    for (const item of row.reactions) {
      const current = reactions.get(item.emoji) ?? { count: 0, mine: false };
      reactions.set(item.emoji, {
        count: current.count + 1,
        mine: current.mine || item.userId === actorId,
      });
    }
    const context =
      row.contextType &&
      row.contextId &&
      (await this.canAccessContext(
        row.contextType as "ASSIGNMENT" | "EXAM" | "MATERIAL",
        row.contextId,
        actorId,
      ))
        ? await this.contextCard(
            row.contextType as "ASSIGNMENT" | "EXAM" | "MATERIAL",
            row.contextId,
          )
        : undefined;
    return {
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      senderName: row.sender.displayName,
      senderAvatarUrl: this.avatarUrl(row.sender),
      clientMessageId: row.clientMessageId,
      content: row.content,
      replyTo: row.replyTo
        ? {
            id: row.replyTo.id,
            senderName: row.replyTo.sender.displayName,
            content: row.replyTo.deletedAt ? "" : row.replyTo.content.slice(0, 160),
            recalled: Boolean(row.replyTo.deletedAt),
          }
        : undefined,
      attachments: row.attachments.map((item) => ({
        id: item.id,
        originalName: item.originalName,
        mimeType: item.mimeType,
        sizeBytes: Number(item.sizeBytes),
        canPreview:
          item.mimeType === "application/pdf" ||
          item.mimeType.startsWith("image/") ||
          item.mimeType.startsWith("audio/"),
      })),
      mentionedUserIds: row.mentions.map((item) => item.mentionedUserId),
      context,
      reactions: CHAT_REACTIONS.filter((emoji) => reactions.has(emoji)).map(
        (emoji) => ({ emoji, ...reactions.get(emoji)! }),
      ),
      editedAt: row.editedAt?.toISOString(),
      createdAt: row.createdAt.toISOString(),
    };
  }

  /** Kiểm tra quyền hiện tại của người dùng đối với đối tượng gắn trong thẻ chat. */
  private async canAccessContext(
    type: "ASSIGNMENT" | "EXAM" | "MATERIAL",
    contextId: string,
    userId: string,
  ): Promise<boolean> {
<<<<<<< HEAD:apps/api/src/learning/chat.service.ts
    const classId =
      type === "ASSIGNMENT"
        ? (
            await this.prisma.assignment.findUnique({
              where: { id: contextId },
              select: { classId: true },
            })
          )?.classId
        : type === "EXAM"
          ? (
              await this.prisma.exam.findUnique({
                where: { id: contextId },
                select: { classId: true },
              })
            )?.classId
          : await this.materialContextClassId(contextId);
    if (classId === true) return true;
=======
    const resource = type === "ASSIGNMENT"
      ? await this.prisma.assignment.findUnique({ where: { id: contextId }, select: { classId: true, hidden: true } })
      : type === "MATERIAL"
        ? await this.prisma.material.findUnique({ where: { id: contextId }, select: { classId: true, visibility: true } })
        : await this.prisma.exam.findUnique({ where: { id: contextId }, select: { classId: true, hidden: true } });
    const classId = resource?.classId;
    const hidden = resource && (("hidden" in resource && resource.hidden) || ("visibility" in resource && resource.visibility !== "PUBLISHED"));
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.service.ts
    if (!classId) return false;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { roles: { select: { role: { select: { code: true } } } } },
    });
    if (
      user?.roles.some((item) =>
        ["SYSTEM_ADMIN", "CENTER_MANAGER"].includes(item.role.code),
      )
    )
      return true;
    return Boolean(
      await this.prisma.learningClass.findFirst({
        where: {
          id: classId,
          OR: [
            { instructors: { some: { instructorId: userId } } },
            ...(hidden ? [] : [{ enrollments: { some: { learnerId: userId, status: "ACTIVE" as const } } }]),
          ],
        },
        select: { id: true },
      }),
    );
  }

  /** Lớp của học liệu để kiểm tra quyền; true nếu là học liệu dùng chung đã phát hành, ai cũng xem được. */
  private async materialContextClassId(
    materialId: string,
  ): Promise<string | true | null | undefined> {
    const material = await this.prisma.material.findUnique({
      where: { id: materialId },
      select: {
        classId: true,
        scope: true,
        visibility: true,
        quarantinedAt: true,
      },
    });
    if (
      material?.scope === "SHARED" &&
      material.visibility === "PUBLISHED" &&
      !material.quarantinedAt
    )
      return true;
    return material?.classId;
  }

  /** Tạo nhãn và đường dẫn sâu cho thẻ ngữ cảnh đã được cấp quyền. */
  private async contextCard(
    type: "ASSIGNMENT" | "EXAM" | "MATERIAL",
    contextId: string,
  ): Promise<ChatMessageView["context"]> {
    if (type === "ASSIGNMENT") {
      const row = await this.prisma.assignment.findUnique({
        where: { id: contextId },
        select: { title: true, classId: true },
      });
      return row
        ? {
            type,
            id: contextId,
            title: row.title,
            href: `/academic?classId=${encodeURIComponent(row.classId)}&assignmentId=${encodeURIComponent(contextId)}`,
          }
        : undefined;
    }
    if (type === "EXAM") {
      const row = await this.prisma.exam.findUnique({
        where: { id: contextId },
        select: { title: true, classId: true },
      });
      return row
        ? {
            type,
            id: contextId,
            title: row.title,
            href: `/exams?classId=${encodeURIComponent(row.classId)}&examId=${encodeURIComponent(contextId)}`,
          }
        : undefined;
    }
    const row = await this.prisma.material.findUnique({
      where: { id: contextId },
      select: {
        name: true,
        classId: true,
        visibility: true,
        quarantinedAt: true,
      },
    });
    return row && row.visibility === "PUBLISHED" && !row.quarantinedAt
      ? {
          type,
          id: contextId,
          title: row.name,
          href: row.classId
            ? `/materials?classId=${encodeURIComponent(row.classId)}&materialId=${encodeURIComponent(contextId)}`
            : `/materials?materialId=${encodeURIComponent(contextId)}`,
        }
      : undefined;
  }

  /** Giới hạn và xác thực định dạng tệp (MIME + magic bytes + cấu trúc DOCX) trước khi quét virus/lưu storage. */
  private async validateFiles(files: UploadedChatFile[]): Promise<void> {
    if (files.length > 5)
      throw new BadRequestException("Mỗi tin nhắn được đính kèm tối đa 5 tệp.");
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
      if (!file.originalName.trim() || file.originalName.length > 255)
        throw new BadRequestException("Tên tệp chat không hợp lệ.");
      if (
        file.size <= 0 ||
        file.size > 10 * 1024 * 1024 ||
        file.buffer.length !== file.size
      )
        throw new BadRequestException(
          `Tệp ${file.originalName} phải có dung lượng từ 1 byte đến 10 MB.`,
        );
      if (!allowed.has(file.mimeType))
        throw new BadRequestException(
          `Định dạng tệp ${file.originalName} không được hỗ trợ trong chat.`,
        );
      // Không tin MIME client khai báo: nội dung phải khớp chữ ký định dạng.
      await assertSafeUpload(file);
    }
  }

  /** Chọn vai trò đại diện ổn định cho nhãn danh bạ. */
  private primaryRole(roles: string[]): ChatDirectoryEntry["roleCode"] {
    for (const role of [
      "SYSTEM_ADMIN",
      "CENTER_MANAGER",
      "INSTRUCTOR",
      "LEARNER",
    ] as const)
      if (roles.includes(role)) return role;
    return "LEARNER";
  }

  /** Tạo đường dẫn avatar công khai, thay đổi khi người dùng cập nhật ảnh. */
  private avatarUrl(user: { id: string; avatarObjectKey: string | null; avatarUpdatedAt: Date | null }): string | undefined {
    return user.avatarObjectKey
      ? `/account/users/${encodeURIComponent(user.id)}/avatar?v=${user.avatarUpdatedAt?.getTime() ?? 0}`
      : undefined;
  }

  /** Chuẩn hóa chuỗi tìm kiếm để tên có dấu và không dấu cho cùng kết quả. */
  private searchText(value: string): string {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .trim()
      .toLowerCase();
  }
}
