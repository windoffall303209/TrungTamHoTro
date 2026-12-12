import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import type { ByteRange } from "../../infrastructure/storage/http-range-stream.js";
import { openVerifiedObjectStream } from "../../infrastructure/storage/verified-download.js";
import { PrismaService } from "../../core/database/prisma.service.js";
import { Prisma } from "../../generated/prisma/client.js";
import { AntivirusService } from "../../infrastructure/antivirus/antivirus.service.js";
import { ObjectStorageService } from "../../infrastructure/storage/object-storage.service.js";
import type {
  ChatConversationView,
  ChatDirectoryEntry,
  ChatMessagePage,
  ChatMessageView,
  ChatStreamEvent,
} from "./chat.types.js";
import { Observable } from "rxjs";
import { DatabaseEventsService } from "../../core/database/database-events.service.js";
import { normalizeMultipartFileName } from "../../infrastructure/storage/file-transfer.js";
import { isPrismaUniqueConstraintError } from "../../core/database/prisma-errors.js";
import {
  chatAvatarUrl,
  normalizeChatSearchText,
  primaryChatRole,
  type ChatStreamCursor,
  type ConversationMembershipRow,
  type ConversationRow,
  type DirectoryClassRow,
  type MessageRow,
  type UploadedChatFile,
} from "./chat-service.types.js";
import {
  canAllUsersAccessContext,
  resolveContextCardsForActor,
  validateChatFiles,
} from "./chat-context.helpers.js";
import {
  checkDirectTargetEligibilitySql,
  loadConversationSummariesSql,
  loadMessagePageSql,
  loadSingleConversationSql,
  mapMessageWithContext,
  mapSqlConversationSummaries,
  mapSqlMessageRow,
} from "./chat-sql.helpers.js";

export type { UploadedChatFile } from "./chat-service.types.js";

@Injectable()
/** Quản lý danh bạ và hội thoại theo quan hệ lớp, không mở rộng phạm vi từ dữ liệu hồ sơ riêng tư. */
export class ChatService {
  private readonly activeViewers = new Map<string, Map<symbol, number>>();
  constructor(
    private readonly prisma: PrismaService,
    private readonly objectStorage: ObjectStorageService,
    private readonly antivirus: AntivirusService,
    @Optional() private readonly databaseEvents?: DatabaseEventsService,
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
        const roleCode = primaryChatRole(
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
          avatarUrl: chatAvatarUrl(member),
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
            avatarUrl: chatAvatarUrl(user),
            roleCode: primaryChatRole(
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
            avatarUrl: chatAvatarUrl(user),
            roleCode: primaryChatRole(user.roles.map((item) => item.role.code)),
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
            avatarUrl: chatAvatarUrl(user),
            roleCode: primaryChatRole(user.roles.map((item) => item.role.code)),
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
    const normalized = normalizeChatSearchText(query);
    return [...entries.values()]
      .filter(
        (entry) =>
          !normalized ||
          normalizeChatSearchText(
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

  /** Mở đúng một hội thoại riêng cho một cặp người dùng, kiểm quyền trực tiếp theo targetUserId thay vì tải cả danh bạ. */
  async openDirect(
    session: AuthenticatedSession,
    targetUserId: string,
  ): Promise<ChatConversationView> {
    if (targetUserId === session.user.id)
      throw new BadRequestException(
        "Không thể tự mở hội thoại với chính mình.",
      );
    const directKey = [session.user.id, targetUserId].sort().join(":");
    if (typeof this.prisma.$queryRaw === "function") {
      const eligibility = await checkDirectTargetEligibilitySql(this.prisma, session, targetUserId);
      if (!eligibility)
        throw new NotFoundException(
          "Không tìm thấy người dùng trong phạm vi có thể liên hệ.",
        );
      // Fast-path: hội thoại riêng đã tồn tại và cả hai thành viên đều ACTIVE với đúng roleSnapshot -> bỏ qua transaction ghi.
      const existingView = await loadSingleConversationSql(this.prisma, 
        directKey,
        session.user.id,
      );
      if (existingView) {
        const actorMember = existingView.members.find((m) => m.userId === session.user.id);
        const targetMember = existingView.members.find((m) => m.userId === targetUserId);
        if (
          actorMember?.status === "ACTIVE" &&
          actorMember.roleCode === eligibility.actorRole &&
          targetMember?.status === "ACTIVE" &&
          targetMember.roleCode === eligibility.targetRole
        ) {
          return existingView;
        }
      }
      const newConversationId = `conversation-${randomUUID()}`;
      // Truyền thời điểm UTC từ JS Date để khớp kiểu timestamp without time zone của Prisma, tránh lệch múi giờ phiên PG.
      const createdAt = new Date();
      await this.prisma.$executeRaw`
        WITH upserted AS (
          INSERT INTO chat_conversations (id, type, direct_key, created_by_id, created_at, updated_at)
          VALUES (${newConversationId}, 'DIRECT'::"ChatConversationType", ${directKey}, ${session.user.id}, ${createdAt}, ${createdAt})
          ON CONFLICT (direct_key) DO UPDATE SET direct_key = EXCLUDED.direct_key
          RETURNING id
        )
        INSERT INTO chat_conversation_members (conversation_id, user_id, role_snapshot, status, joined_at)
        SELECT upserted.id, member_rows.user_id, member_rows.role_snapshot, 'ACTIVE'::"ChatMemberStatus", ${createdAt}
        FROM upserted
        CROSS JOIN (
          VALUES
            (${session.user.id}::text, ${eligibility.actorRole}::text),
            (${targetUserId}::text, ${eligibility.targetRole}::text)
        ) AS member_rows(user_id, role_snapshot)
        ON CONFLICT (conversation_id, user_id) DO UPDATE
          SET status = 'ACTIVE'::"ChatMemberStatus",
              removed_at = NULL,
              role_snapshot = EXCLUDED.role_snapshot
      `;
      const createdView = await loadSingleConversationSql(this.prisma, 
        directKey,
        session.user.id,
      );
      if (createdView) return createdView;
    }
    const allowed = await this.directory(session, "", Number.MAX_SAFE_INTEGER);
    if (!allowed.some((entry) => entry.id === targetUserId))
      throw new NotFoundException(
        "Không tìm thấy người dùng trong phạm vi có thể liên hệ.",
      );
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
            roleSnapshot: primaryChatRole(
              user.roles.map((item) => item.role.code),
            ),
          },
          create: {
            conversationId: conversation.id,
            userId: user.id,
            roleSnapshot: primaryChatRole(
              user.roles.map((item) => item.role.code),
            ),
          },
        });
      return this.loadConversation(transaction, conversation.id);
    });
    return this.mapConversation(row, session.user.id);
  }

  /** Liệt kê hội thoại riêng 1-1 của thành viên, tính chưa đọc và tin mới nhất trong 1 truy vấn SQL (giữ fallback cho unit test mock). */
  async listConversations(
    session: AuthenticatedSession,
  ): Promise<ChatConversationView[]> {
    if (typeof this.prisma.$queryRaw === "function") {
      const rows = await loadConversationSummariesSql(this.prisma, session.user.id);
      return mapSqlConversationSummaries(this.prisma, rows, session.user.id);
    }
    const rows = await this.prisma.chatConversation.findMany({
      where: { type: "DIRECT", members: { some: { userId: session.user.id } } },
      include: {
        members: { include: { user: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            sender: true,
            replyTo: { include: { sender: true } },
            attachments: true,
            mentions: true,
          },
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
    const membership = await this.resolveMembershipLite(
      conversationId,
      session.user.id,
    );
    const upperBound =
      membership.status === "REMOVED" &&
      membership.removedAt &&
      (!beforeDate || membership.removedAt < beforeDate)
        ? membership.removedAt
        : beforeDate;
    // Cursor có ID chỉ được dùng khi mốc rời nhóm không chặn các tin cùng thời điểm.
    const useIdCursor = Boolean(
      beforeId !== undefined &&
      beforeDate &&
      (membership.status !== "REMOVED" || !membership.removedAt || beforeDate < membership.removedAt),
    );
    if (typeof this.prisma.$queryRaw === "function") {
      const rows = await loadMessagePageSql(this.prisma, 
        conversationId,
        take + 1,
        useIdCursor ? { kind: "idCursor", beforeDate: beforeDate!, beforeId: beforeId! } : { kind: "upperBound", upperBound },
      );
      const hasNext = rows.length > take;
      const page = rows.slice(0, take);
      const last = page.at(-1);
      const nextRow = hasNext ? rows[take] : undefined;
      const nextCursor = nextRow && last
        ? `${last.createdAt.toISOString()}${nextRow.createdAt.getTime() === last.createdAt.getTime() ? `|${last.id}` : ""}`
        : undefined;
      const ordered = page.reverse();
      const contextMap = await resolveContextCardsForActor(this.prisma, 
        session.user.id,
        ordered.map((row) => ({ contextType: row.contextType, contextId: row.contextId })),
      );
      return {
        items: ordered.map((row) => mapSqlMessageRow(row, contextMap)),
        nextCursor,
      };
    }
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        conversationId,
        ...(useIdCursor
          ? { OR: [{ createdAt: { lt: beforeDate } }, { createdAt: beforeDate, id: { lt: beforeId } }] }
          : { createdAt: upperBound ? { lt: upperBound } : undefined }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: take + 1,
      include: {
        sender: true,
        replyTo: { include: { sender: true } },
        attachments: true,
        mentions: true,
      },
    });
    const hasNext = rows.length > take;
    const page = rows.slice(0, take);
    const last = page.at(-1);
    const nextRow = hasNext ? rows[take] : undefined;
    // Chỉ thêm ID khi trang kế tiếp có tin trùng timestamp; cursor ISO cũ vẫn hợp lệ.
    const nextCursor = nextRow && last
      ? `${last.createdAt.toISOString()}${nextRow.createdAt.getTime() === last.createdAt.getTime() ? `|${last.id}` : ""}`
      : undefined;
    const ordered = page.reverse();
    const contextMap = await resolveContextCardsForActor(this.prisma, 
      session.user.id,
      ordered.map((row) => ({ contextType: row.contextType, contextId: row.contextId })),
    );
    return {
      items: await Promise.all(
        ordered.map((row) => this.mapMessageForActor(row, session.user.id, contextMap)),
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
    if (membership.status !== "ACTIVE")
      throw new ConflictException(
        "Bạn đã rời hội thoại và chỉ còn quyền đọc lịch sử.",
      );
    await validateChatFiles(files);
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
      include: {
        sender: true,
        replyTo: { include: { sender: true } },
        attachments: true,
        mentions: true,
      },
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
      const everyoneAllowed = await canAllUsersAccessContext(this.prisma, 
        input.contextType,
        input.contextId,
        activeMembers.map((member) => member.userId),
      );
      if (!everyoneAllowed)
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
              originalName: normalizeMultipartFileName(file.originalName),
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
          include: {
            sender: true,
            replyTo: { include: { sender: true } },
            attachments: true,
            mentions: true,
          },
        });
      });
      return this.mapMessageForActor(row, session.user.id);
    } catch (error) {
      await Promise.allSettled(
        stored.map((file) => this.objectStorage.remove(file.objectKey)),
      );
      if (isPrismaUniqueConstraintError(error)) {
        const duplicated = await this.prisma.chatMessage.findUnique({
          where: {
            senderId_clientMessageId: {
              senderId: session.user.id,
              clientMessageId: input.clientMessageId,
            },
          },
          include: {
            sender: true,
            replyTo: { include: { sender: true } },
            attachments: true,
            mentions: true,
          },
        });
        if (duplicated) {
          if (duplicated.conversationId !== conversationId)
            throw new ConflictException(
              "Mã gửi lại đã được dùng cho hội thoại khác.",
            );
          return this.mapMessageForActor(duplicated, session.user.id);
        }
      }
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

  /** Phát tin mới qua SSE, đồng thời ghi nhận người đang xem để tránh notification dư thừa. */
  watchMessages(
    conversationId: string,
    session: AuthenticatedSession,
    lastEventId?: string,
  ): Observable<ChatStreamEvent> {
    return new Observable((subscriber) => {
      if (!this.databaseEvents) {
        subscriber.error(new Error("Database event listener is unavailable."));
        return;
      }
      const viewerKey = `${conversationId}:${session.user.id}`;
      const viewerId = Symbol();
      let closed = false;
      let initialized = false;
      let running = false;
      let pending = true;
      let cursor: ChatStreamCursor = { sequence: 0n };

      // Comment SSE giữ kết nối mạng, không thay Last-Event-ID và không truy vấn database.
      const refreshViewer = (): void => {
        if (closed || !initialized) return;
        const viewers = this.activeViewers.get(viewerKey) ?? new Map<symbol, number>();
        viewers.set(viewerId, Date.now());
        this.activeViewers.set(viewerKey, viewers);
        subscriber.next({ comment: "heartbeat" });
      };

      // Gộp tín hiệu khi đang đọc và drain hết trang, không xếp hàng một query cho mỗi notification.
      const drain = async (): Promise<void> => {
        if (closed || !initialized || running) return;
        running = true;
        try {
          while (pending && !closed) {
            pending = false;
            let more = true;
            while (more && !closed) {
              const messages = await this.pollMessages(conversationId, session.user.id, cursor);
              if (closed) return;
              for (const message of messages) {
                const { streamSequence, ...data } = message;
                cursor = { sequence: streamSequence };
                subscriber.next({ data, id: message.id });
                if (closed) return;
              }
              more = messages.length === 100;
            }
          }
        } catch (error) {
          if (!closed) subscriber.error(error);
        } finally {
          running = false;
        }
      };

      // Đăng ký trước catch-up; resync sau LISTEN/reconnect đóng khoảng trống lúc listener chưa sẵn sàng.
      const signals = this.databaseEvents.watch().subscribe({
        next: (event) => {
          if (event.kind === "resync" || (event.kind === "chat" && event.key === conversationId)) {
            pending = true;
            void drain();
          }
        },
        error: (error: unknown) => subscriber.error(error),
        complete: () => subscriber.complete(),
      });
      const heartbeat = setInterval(refreshViewer, 5000);
      // Xác thực và khôi phục cursor trước lần đọc bù đầu tiên.
      void (async (): Promise<void> => {
        try {
          await this.resolveMembership(conversationId, session.user.id);
          if (closed) return;
          let resumed = false;
          if (lastEventId && lastEventId.length <= 191) {
            const resumedMessage = await this.prisma.chatMessage.findFirst({
              where: { id: lastEventId, conversationId },
              select: { streamSequence: true },
            });
            if (resumedMessage) {
              cursor = { sequence: resumedMessage.streamSequence };
              resumed = true;
            }
          }
          if (!resumed && !closed) {
            // Một snapshot SQL: không bỏ qua tin vừa commit giữa đọc cửa sổ gần đây và watermark.
            const [start] = await this.prisma.$queryRaw<Array<{ sequence: bigint }>>`
              SELECT COALESCE(
                (SELECT MIN(stream_sequence)-1 FROM chat_messages
                 WHERE conversation_id=${conversationId} AND created_at >= ${new Date(Date.now() - 10000)}),
                (SELECT message_sequence FROM chat_conversations WHERE id=${conversationId}), 0)::bigint AS sequence`;
            cursor = { sequence: start?.sequence ?? 0n };
          }
          if (closed) return;
          initialized = true;
          refreshViewer();
          await drain();
        } catch (error) {
          if (!closed) subscriber.error(error);
        }
      })();
      return () => {
        closed = true;
        signals.unsubscribe();
        clearInterval(heartbeat);
        const viewers = this.activeViewers.get(viewerKey);
        viewers?.delete(viewerId);
        if (viewers?.size === 0) this.activeViewers.delete(viewerKey);
      };
    });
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
        content: { contains: query, mode: "insensitive" },
        ...(membership.removedAt
          ? { createdAt: { lte: membership.removedAt } }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        sender: true,
        replyTo: { include: { sender: true } },
        attachments: true,
        mentions: true,
      },
    });
    const contextMap = await resolveContextCardsForActor(this.prisma, 
      session.user.id,
      rows.map((row) => ({ contextType: row.contextType, contextId: row.contextId })),
    );
    return Promise.all(
      rows.map((row) => this.mapMessageForActor(row, session.user.id, contextMap)),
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

  /** Mở luồng tải tệp chat có hỗ trợ HTTP Range sau khi đối chiếu membership và thời điểm rời nhóm. */
  async readAttachmentStream(
    messageId: string,
    attachmentId: string,
    session: AuthenticatedSession,
    rangeHeader?: string,
  ): Promise<{
    stream: Readable;
    totalSize: number;
    range?: ByteRange;
    fileName: string;
    mimeType: string;
  }> {
    const attachment = await this.prisma.chatMessageAttachment.findFirst({
      where: { id: attachmentId, messageId },
      include: { message: true },
    });
    if (!attachment) throw new NotFoundException("Không tìm thấy tệp chat.");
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
    const opened = await openVerifiedObjectStream({
      objectStorage: this.objectStorage,
      objectKey: attachment.objectKey,
      expectedSize: Number(attachment.sizeBytes),
      rangeHeader,
    });
    return {
      ...opened,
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

  /** Đọc trạng thái thành viên tối gọn cho các đường đọc chỉ cần status và removedAt. */
  private async resolveMembershipLite(
    conversationId: string,
    userId: string,
  ): Promise<{ status: "ACTIVE" | "REMOVED"; removedAt: Date | null }> {
    const membership = await this.prisma.chatConversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { status: true, removedAt: true },
    });
    if (!membership)
      throw new NotFoundException(
        "Không tìm thấy hội thoại trong phạm vi truy cập.",
      );
    return membership;
  }

  /** Đọc trạng thái thành viên của hội thoại riêng 1-1. */
  private async resolveMembership(
    conversationId: string,
    userId: string,
  ): Promise<ConversationMembershipRow> {
    const membership = await this.prisma.chatConversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      include: { conversation: true },
    });
    if (!membership || (membership.conversation && membership.conversation.type !== "DIRECT"))
      throw new NotFoundException(
        "Không tìm thấy hội thoại trong phạm vi truy cập.",
      );
    return membership;
  }

  /** Nạp đầy đủ dữ liệu cần ánh xạ một hội thoại riêng 1-1. */
  private loadConversation(
    database: PrismaService | Prisma.TransactionClient,
    conversationId: string,
  ): Promise<ConversationRow> {
    return database.chatConversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        members: { include: { user: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            sender: true,
            replyTo: { include: { sender: true } },
            attachments: true,
            mentions: true,
          },
        },
      },
    });
  }

  /** Đọc theo sequence được tuần tự hóa tới commit, không phụ thuộc timestamp hoặc thứ tự ID. */
  private async pollMessages(
    conversationId: string,
    actorId: string,
    cursor: ChatStreamCursor,
  ): Promise<Array<ChatMessageView & { streamSequence: bigint }>> {
    // Projection cập nhật cùng ghi danh/phân công, không chờ TTL đồng bộ.
    const membership = await this.resolveMembership(conversationId, actorId);
    if (membership.status !== "ACTIVE") return [];
    const rows = await this.prisma.chatMessage.findMany({
      where: {
        conversationId,
        streamSequence: { gt: cursor.sequence },
        conversation: { members: { some: { userId: actorId, status: "ACTIVE" } } },
      },
      orderBy: { streamSequence: "asc" },
      take: 100,
      include: {
        sender: true,
        replyTo: { include: { sender: true } },
        attachments: true,
        mentions: true,
      },
    });
    const contextMap = await resolveContextCardsForActor(this.prisma, 
      actorId,
      rows.map((row) => ({ contextType: row.contextType, contextId: row.contextId })),
    );
    return Promise.all(
      rows.map(async (row) => ({
        ...(await this.mapMessageForActor(row, actorId, contextMap)),
        streamSequence: row.streamSequence,
      })),
    );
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
      type: "DIRECT",
      title: other?.user.displayName ?? "Hội thoại",
      members: row.members.map((member) => ({
        userId: member.userId,
        displayName: member.user.displayName,
        avatarUrl: chatAvatarUrl(member.user),
        roleCode: member.roleSnapshot,
        status: member.status,
      })),
      lastMessage: row.messages[0]
        ? await this.mapMessageForActor(row.messages[0], actorId)
        : undefined,
      unreadCount,
      readOnly: actor?.status === "REMOVED",
      mutedUntil: actor?.mutedUntil?.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Ánh xạ tin nhắn đơn lẻ và tái sử dụng bảng thẻ ngữ cảnh đã gom lô nếu caller truyền sẵn. */
  private async mapMessageForActor(
    row: MessageRow,
    actorId: string,
    preloadedContextMap?: Map<string, ChatMessageView["context"]>,
  ): Promise<ChatMessageView> {
    const contextMap =
      preloadedContextMap ??
      (await resolveContextCardsForActor(this.prisma, actorId, [
        { contextType: row.contextType, contextId: row.contextId },
      ]));
    return mapMessageWithContext(row, contextMap);
  }

}