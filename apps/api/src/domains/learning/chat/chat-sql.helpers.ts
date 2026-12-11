import type { AuthenticatedSession } from "../../../auth/auth.service.js";
import type { PrismaService } from "../../../database/prisma.service.js";
import { normalizeMultipartFileName } from "../../../infrastructure/file-transfer.js";
import type {
  ChatConversationView,
  ChatDirectoryEntry,
  ChatMessageView,
} from "./chat.types.js";
import { resolveContextCardsForActor } from "./chat-context.helpers.js";
import {
  chatAvatarUrl,
  contextCacheKey,
  parseJsonField,
  primaryChatRole,
  toDateValue,
  type MessageRow,
  type SqlChatAttachmentJson,
  type SqlChatMemberJson,
  type SqlChatMessageJson,
  type SqlConversationSummaryRow,
  type SqlDirectTargetEligibilityRow,
  type SqlMessageListRow,
} from "./chat-service.types.js";

/** Kiểm tra quyền mở hội thoại riêng trực tiếp theo targetUserId bằng đúng 1 câu SQL thay vì nạp cả danh bạ. */
export async function checkDirectTargetEligibilitySql(
  prisma: PrismaService,
  session: AuthenticatedSession,
  targetUserId: string,
): Promise<{
  actorRole: ChatDirectoryEntry["roleCode"];
  targetRole: ChatDirectoryEntry["roleCode"];
} | null> {
  const isStaffActor =
    session.roleCode === "CENTER_MANAGER" || session.roleCode === "SYSTEM_ADMIN";
  const rows = await prisma.$queryRaw<SqlDirectTargetEligibilityRow[]>`
    SELECT
      target.id AS "targetId",
      COALESCE(
        (
          SELECT array_agg(r.code)
          FROM user_roles ur
          JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = target.id
        ),
        ARRAY[]::text[]
      ) AS "targetRoles",
      COALESCE(
        (
          SELECT array_agg(r.code)
          FROM user_roles ur
          JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = ${session.user.id}
        ),
        ARRAY[]::text[]
      ) AS "actorRoles",
      (
        ${isStaffActor}
        OR EXISTS (
          SELECT 1
          FROM user_roles ur
          JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = target.id
            AND r.code IN ('SYSTEM_ADMIN', 'CENTER_MANAGER')
        )
        OR EXISTS (
          SELECT 1
          FROM chat_conversations c
          JOIN chat_conversation_members m1
            ON m1.conversation_id = c.id
           AND m1.user_id = ${session.user.id}
           AND m1.status = 'ACTIVE'::"ChatMemberStatus"
          JOIN chat_conversation_members m2
            ON m2.conversation_id = c.id
           AND m2.user_id = target.id
          WHERE c.type = 'DIRECT'::"ChatConversationType"
            AND EXISTS (SELECT 1 FROM chat_messages msg WHERE msg.conversation_id = c.id)
        )
        OR EXISTS (
          SELECT 1
          FROM learning_classes lc
          WHERE (
            EXISTS (SELECT 1 FROM class_instructors ci WHERE ci.class_id = lc.id AND ci.instructor_id = ${session.user.id})
            OR EXISTS (SELECT 1 FROM class_enrollments ce WHERE ce.class_id = lc.id AND ce.learner_id = ${session.user.id} AND ce.status = 'ACTIVE'::"EnrollmentStatus")
          )
          AND (
            EXISTS (SELECT 1 FROM class_instructors ci WHERE ci.class_id = lc.id AND ci.instructor_id = target.id)
            OR EXISTS (SELECT 1 FROM class_enrollments ce WHERE ce.class_id = lc.id AND ce.learner_id = target.id AND ce.status = 'ACTIVE'::"EnrollmentStatus")
          )
        )
      ) AS "allowed"
    FROM users target
    WHERE target.id = ${targetUserId}
      AND target.status = 'ACTIVE'::"UserStatus"
    LIMIT 1
  `;
  const row = rows[0];
  if (!row || !row.allowed) return null;
  const targetRole = primaryChatRole(row.targetRoles ?? []);
  const actorRole = primaryChatRole(row.actorRoles ?? []);
  return { actorRole, targetRole };
}

/** Tải toàn bộ danh sách hội thoại riêng 1-1 của actor kèm thành viên, tin cuối và số tin chưa đọc trong 1 truy vấn SQL. */
export function loadConversationSummariesSql(
  prisma: PrismaService,
  actorId: string,
): Promise<SqlConversationSummaryRow[]> {
  return prisma.$queryRaw<SqlConversationSummaryRow[]>`
    SELECT
      c.id,
      c.type::text AS "type",
      c.updated_at AS "updatedAt",
      me.status::text AS "actorStatus",
      me.muted_until AS "actorMutedUntil",
      (
        SELECT count(*)::int
        FROM chat_messages um
        WHERE um.conversation_id = c.id
          AND um.sender_id <> ${actorId}
          AND um.created_at > COALESCE(me.last_read_at, me.joined_at)
          AND (me.removed_at IS NULL OR um.created_at <= me.removed_at)
      ) AS "unreadCount",
      COALESCE((
        SELECT json_agg(
          json_build_object(
            'userId', cm.user_id,
            'displayName', u.display_name,
            'avatarObjectKey', u.avatar_object_key,
            'avatarUpdatedAt', u.avatar_updated_at,
            'roleCode', cm.role_snapshot,
            'status', cm.status::text
          )
        )
        FROM chat_conversation_members cm
        JOIN users u ON u.id = cm.user_id
        WHERE cm.conversation_id = c.id
      ), '[]'::json) AS "membersJson",
      (
        SELECT json_build_object(
          'id', lm.id,
          'conversationId', lm.conversation_id,
          'senderId', lm.sender_id,
          'senderName', su.display_name,
          'senderAvatarObjectKey', su.avatar_object_key,
          'senderAvatarUpdatedAt', su.avatar_updated_at,
          'clientMessageId', lm.client_message_id,
          'content', lm.content,
          'contextType', lm.context_type,
          'contextId', lm.context_id,
          'createdAt', lm.created_at,
          'replyTo', CASE WHEN rm.id IS NOT NULL THEN json_build_object(
            'id', rm.id,
            'senderName', rsu.display_name,
            'content', left(rm.content, 160)
          ) ELSE NULL END,
          'attachments', COALESCE((
            SELECT json_agg(
              json_build_object(
                'id', att.id,
                'originalName', att.original_name,
                'mimeType', att.mime_type,
                'sizeBytes', att.size_bytes::text
              )
              ORDER BY att.created_at ASC
            )
            FROM chat_message_attachments att
            WHERE att.message_id = lm.id
          ), '[]'::json),
          'mentionedUserIds', COALESCE((
            SELECT json_agg(mn.mentioned_user_id)
            FROM chat_message_mentions mn
            WHERE mn.message_id = lm.id
          ), '[]'::json)
        )
        FROM chat_messages lm
        JOIN users su ON su.id = lm.sender_id
        LEFT JOIN chat_messages rm ON rm.id = lm.reply_to_id
        LEFT JOIN users rsu ON rsu.id = rm.sender_id
        WHERE lm.conversation_id = c.id
        ORDER BY lm.created_at DESC
        LIMIT 1
      ) AS "lastMessageJson"
    FROM chat_conversation_members me
    JOIN chat_conversations c ON c.id = me.conversation_id
    WHERE me.user_id = ${actorId}
      AND c.type = 'DIRECT'::"ChatConversationType"
    ORDER BY c.updated_at DESC
  `;
}

/** Tải đúng một hội thoại riêng theo directKey trong 1 truy vấn SQL cho đường mở hội thoại nhanh. */
export async function loadSingleConversationSql(
  prisma: PrismaService,
  directKey: string,
  actorId: string,
): Promise<ChatConversationView | null> {
  const rows = await prisma.$queryRaw<SqlConversationSummaryRow[]>`
    SELECT
      c.id,
      c.type::text AS "type",
      c.updated_at AS "updatedAt",
      COALESCE(me.status::text, 'ACTIVE') AS "actorStatus",
      me.muted_until AS "actorMutedUntil",
      0::int AS "unreadCount",
      COALESCE((
        SELECT json_agg(
          json_build_object(
            'userId', cm.user_id,
            'displayName', u.display_name,
            'avatarObjectKey', u.avatar_object_key,
            'avatarUpdatedAt', u.avatar_updated_at,
            'roleCode', cm.role_snapshot,
            'status', cm.status::text
          )
        )
        FROM chat_conversation_members cm
        JOIN users u ON u.id = cm.user_id
        WHERE cm.conversation_id = c.id
      ), '[]'::json) AS "membersJson",
      (
        SELECT json_build_object(
          'id', lm.id,
          'conversationId', lm.conversation_id,
          'senderId', lm.sender_id,
          'senderName', su.display_name,
          'senderAvatarObjectKey', su.avatar_object_key,
          'senderAvatarUpdatedAt', su.avatar_updated_at,
          'clientMessageId', lm.client_message_id,
          'content', lm.content,
          'contextType', lm.context_type,
          'contextId', lm.context_id,
          'createdAt', lm.created_at,
          'replyTo', CASE WHEN rm.id IS NOT NULL THEN json_build_object(
            'id', rm.id,
            'senderName', rsu.display_name,
            'content', left(rm.content, 160)
          ) ELSE NULL END,
          'attachments', COALESCE((
            SELECT json_agg(
              json_build_object(
                'id', att.id,
                'originalName', att.original_name,
                'mimeType', att.mime_type,
                'sizeBytes', att.size_bytes::text
              )
              ORDER BY att.created_at ASC
            )
            FROM chat_message_attachments att
            WHERE att.message_id = lm.id
          ), '[]'::json),
          'mentionedUserIds', COALESCE((
            SELECT json_agg(mn.mentioned_user_id)
            FROM chat_message_mentions mn
            WHERE mn.message_id = lm.id
          ), '[]'::json)
        )
        FROM chat_messages lm
        JOIN users su ON su.id = lm.sender_id
        LEFT JOIN chat_messages rm ON rm.id = lm.reply_to_id
        LEFT JOIN users rsu ON rsu.id = rm.sender_id
        WHERE lm.conversation_id = c.id
        ORDER BY lm.created_at DESC
        LIMIT 1
      ) AS "lastMessageJson"
    FROM chat_conversations c
    LEFT JOIN chat_conversation_members me
      ON me.conversation_id = c.id AND me.user_id = ${actorId}
    WHERE c.direct_key = ${directKey}
      AND c.type = 'DIRECT'::"ChatConversationType"
    LIMIT 1
  `;
  if (!rows.length) return null;
  const mapped = await mapSqlConversationSummaries(prisma, rows, actorId);
  return mapped[0] ?? null;
}

/** Ánh xạ kết quả truy vấn tổng hợp hội thoại SQL sang hợp đồng ChatConversationView kèm gom lô thẻ ngữ cảnh. */
export async function mapSqlConversationSummaries(
  prisma: PrismaService,
  rows: SqlConversationSummaryRow[],
  actorId: string,
): Promise<ChatConversationView[]> {
  const lastMessages = rows.map((row) =>
    parseJsonField<SqlChatMessageJson | null>(row.lastMessageJson, null),
  );
  const contextMap = await resolveContextCardsForActor(
    prisma,
    actorId,
    lastMessages.map((msg) => ({
      contextType: msg?.contextType ?? null,
      contextId: msg?.contextId ?? null,
    })),
  );
  return rows.map((row, idx) => {
    const membersRaw = parseJsonField<SqlChatMemberJson[]>(row.membersJson, []);
    const members = membersRaw.map((member) => ({
      userId: member.userId,
      displayName: member.displayName,
      avatarUrl: chatAvatarUrl({
        id: member.userId,
        avatarObjectKey: member.avatarObjectKey,
        avatarUpdatedAt: toDateValue(member.avatarUpdatedAt),
      }),
      roleCode: member.roleCode,
      status: member.status,
    }));
    const other = members.find((member) => member.userId !== actorId);
    const lastMsg = lastMessages[idx];
    const mutedUntil = toDateValue(row.actorMutedUntil);
    const updatedAt = toDateValue(row.updatedAt) ?? new Date();
    return {
      id: row.id,
      type: "DIRECT",
      title: other?.displayName ?? "Hội thoại",
      members,
      lastMessage: lastMsg ? mapSqlMessageJson(lastMsg, contextMap) : undefined,
      unreadCount: Number(row.unreadCount ?? 0),
      readOnly: row.actorStatus === "REMOVED",
      mutedUntil: mutedUntil?.toISOString(),
      updatedAt: updatedAt.toISOString(),
    };
  });
}

/** Đọc một trang tin nhắn kèm người gửi, tin trả lời, tệp đính kèm và lượt nhắc trong đúng 1 truy vấn SQL. */
export function loadMessagePageSql(
  prisma: PrismaService,
  conversationId: string,
  limit: number,
  cursor:
    | { kind: "idCursor"; beforeDate: Date; beforeId: string }
    | { kind: "upperBound"; upperBound?: Date },
): Promise<SqlMessageListRow[]> {
  if (cursor.kind === "idCursor") {
    return prisma.$queryRaw<SqlMessageListRow[]>`
      SELECT
        m.id,
        m.conversation_id AS "conversationId",
        m.sender_id AS "senderId",
        su.display_name AS "senderName",
        su.avatar_object_key AS "senderAvatarObjectKey",
        su.avatar_updated_at AS "senderAvatarUpdatedAt",
        m.client_message_id AS "clientMessageId",
        m.content,
        m.context_type AS "contextType",
        m.context_id AS "contextId",
        m.created_at AS "createdAt",
        rm.id AS "replyToId",
        rsu.display_name AS "replyToSenderName",
        left(rm.content, 160) AS "replyToContent",
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'id', att.id,
              'originalName', att.original_name,
              'mimeType', att.mime_type,
              'sizeBytes', att.size_bytes::text
            )
            ORDER BY att.created_at ASC
          )
          FROM chat_message_attachments att
          WHERE att.message_id = m.id
        ), '[]'::json) AS "attachmentsJson",
        COALESCE((
          SELECT json_agg(mn.mentioned_user_id)
          FROM chat_message_mentions mn
          WHERE mn.message_id = m.id
        ), '[]'::json) AS "mentionsJson"
      FROM chat_messages m
      JOIN users su ON su.id = m.sender_id
      LEFT JOIN chat_messages rm ON rm.id = m.reply_to_id
      LEFT JOIN users rsu ON rsu.id = rm.sender_id
      WHERE m.conversation_id = ${conversationId}
        AND (
          m.created_at < ${cursor.beforeDate}
          OR (m.created_at = ${cursor.beforeDate} AND m.id < ${cursor.beforeId})
        )
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${limit}
    `;
  }
  if (cursor.upperBound) {
    return prisma.$queryRaw<SqlMessageListRow[]>`
      SELECT
        m.id,
        m.conversation_id AS "conversationId",
        m.sender_id AS "senderId",
        su.display_name AS "senderName",
        su.avatar_object_key AS "senderAvatarObjectKey",
        su.avatar_updated_at AS "senderAvatarUpdatedAt",
        m.client_message_id AS "clientMessageId",
        m.content,
        m.context_type AS "contextType",
        m.context_id AS "contextId",
        m.created_at AS "createdAt",
        rm.id AS "replyToId",
        rsu.display_name AS "replyToSenderName",
        left(rm.content, 160) AS "replyToContent",
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'id', att.id,
              'originalName', att.original_name,
              'mimeType', att.mime_type,
              'sizeBytes', att.size_bytes::text
            )
            ORDER BY att.created_at ASC
          )
          FROM chat_message_attachments att
          WHERE att.message_id = m.id
        ), '[]'::json) AS "attachmentsJson",
        COALESCE((
          SELECT json_agg(mn.mentioned_user_id)
          FROM chat_message_mentions mn
          WHERE mn.message_id = m.id
        ), '[]'::json) AS "mentionsJson"
      FROM chat_messages m
      JOIN users su ON su.id = m.sender_id
      LEFT JOIN chat_messages rm ON rm.id = m.reply_to_id
      LEFT JOIN users rsu ON rsu.id = rm.sender_id
      WHERE m.conversation_id = ${conversationId}
        AND m.created_at < ${cursor.upperBound}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${limit}
    `;
  }
  return prisma.$queryRaw<SqlMessageListRow[]>`
    SELECT
      m.id,
      m.conversation_id AS "conversationId",
      m.sender_id AS "senderId",
      su.display_name AS "senderName",
      su.avatar_object_key AS "senderAvatarObjectKey",
      su.avatar_updated_at AS "senderAvatarUpdatedAt",
      m.client_message_id AS "clientMessageId",
      m.content,
      m.context_type AS "contextType",
      m.context_id AS "contextId",
      m.created_at AS "createdAt",
      rm.id AS "replyToId",
      rsu.display_name AS "replyToSenderName",
      left(rm.content, 160) AS "replyToContent",
      COALESCE((
        SELECT json_agg(
          json_build_object(
            'id', att.id,
            'originalName', att.original_name,
            'mimeType', att.mime_type,
            'sizeBytes', att.size_bytes::text
          )
          ORDER BY att.created_at ASC
        )
        FROM chat_message_attachments att
        WHERE att.message_id = m.id
      ), '[]'::json) AS "attachmentsJson",
      COALESCE((
        SELECT json_agg(mn.mentioned_user_id)
        FROM chat_message_mentions mn
        WHERE mn.message_id = m.id
      ), '[]'::json) AS "mentionsJson"
    FROM chat_messages m
    JOIN users su ON su.id = m.sender_id
    LEFT JOIN chat_messages rm ON rm.id = m.reply_to_id
    LEFT JOIN users rsu ON rsu.id = rm.sender_id
    WHERE m.conversation_id = ${conversationId}
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT ${limit}
  `;
}

/** Ánh xạ dòng tin nhắn SQL sang ChatMessageView bằng bảng thẻ ngữ cảnh đã gom lô sẵn. */
export function mapSqlMessageRow(
  row: SqlMessageListRow,
  contextMap: Map<string, ChatMessageView["context"]>,
): ChatMessageView {
  const attachments = parseJsonField<SqlChatAttachmentJson[]>(row.attachmentsJson, []);
  const mentionedUserIds = parseJsonField<string[]>(row.mentionsJson, []);
  const createdAt = toDateValue(row.createdAt) ?? new Date();
  const context =
    row.contextType && row.contextId
      ? contextMap.get(
          contextCacheKey(
            row.contextType as "ASSIGNMENT" | "EXAM" | "MATERIAL",
            row.contextId,
          ),
        )
      : undefined;
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    senderName: row.senderName,
    senderAvatarUrl: chatAvatarUrl({
      id: row.senderId,
      avatarObjectKey: row.senderAvatarObjectKey,
      avatarUpdatedAt: toDateValue(row.senderAvatarUpdatedAt),
    }),
    clientMessageId: row.clientMessageId,
    content: row.content,
    replyTo: row.replyToId
      ? {
          id: row.replyToId,
          senderName: row.replyToSenderName ?? "",
          content: row.replyToContent ?? "",
        }
      : undefined,
    attachments: attachments.map((item) => ({
      id: item.id,
      originalName: normalizeMultipartFileName(item.originalName),
      mimeType: item.mimeType,
      sizeBytes: Number(item.sizeBytes),
      canPreview:
        item.mimeType === "application/pdf" ||
        item.mimeType.startsWith("image/") ||
        item.mimeType.startsWith("audio/"),
    })),
    mentionedUserIds,
    context,
    createdAt: createdAt.toISOString(),
  };
}

/** Ánh xạ đối tượng JSON lastMessage từ SQL tổng hợp sang ChatMessageView. */
export function mapSqlMessageJson(
  raw: SqlChatMessageJson,
  contextMap: Map<string, ChatMessageView["context"]>,
): ChatMessageView {
  const createdAt = toDateValue(raw.createdAt) ?? new Date();
  const context =
    raw.contextType && raw.contextId
      ? contextMap.get(
          contextCacheKey(
            raw.contextType as "ASSIGNMENT" | "EXAM" | "MATERIAL",
            raw.contextId,
          ),
        )
      : undefined;
  return {
    id: raw.id,
    conversationId: raw.conversationId,
    senderId: raw.senderId,
    senderName: raw.senderName,
    senderAvatarUrl: chatAvatarUrl({
      id: raw.senderId,
      avatarObjectKey: raw.senderAvatarObjectKey,
      avatarUpdatedAt: toDateValue(raw.senderAvatarUpdatedAt),
    }),
    clientMessageId: raw.clientMessageId,
    content: raw.content,
    replyTo: raw.replyTo ?? undefined,
    attachments: (raw.attachments ?? []).map((item) => ({
      id: item.id,
      originalName: normalizeMultipartFileName(item.originalName),
      mimeType: item.mimeType,
      sizeBytes: Number(item.sizeBytes),
      canPreview:
        item.mimeType === "application/pdf" ||
        item.mimeType.startsWith("image/") ||
        item.mimeType.startsWith("audio/"),
    })),
    mentionedUserIds: raw.mentionedUserIds ?? [],
    context,
    createdAt: createdAt.toISOString(),
  };
}

/** Ánh xạ tin nhắn Prisma sang ChatMessageView từ bảng thẻ ngữ cảnh đã giải quyết sẵn theo lô. */
export function mapMessageWithContext(
  row: MessageRow,
  contextMap: Map<string, ChatMessageView["context"]>,
): ChatMessageView {
  const context =
    row.contextType && row.contextId
      ? contextMap.get(
          contextCacheKey(
            row.contextType as "ASSIGNMENT" | "EXAM" | "MATERIAL",
            row.contextId,
          ),
        )
      : undefined;
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    senderName: row.sender.displayName,
    senderAvatarUrl: chatAvatarUrl(row.sender),
    clientMessageId: row.clientMessageId,
    content: row.content,
    replyTo: row.replyTo
      ? {
          id: row.replyTo.id,
          senderName: row.replyTo.sender.displayName,
          content: row.replyTo.content.slice(0, 160),
        }
      : undefined,
    attachments: row.attachments.map((item) => ({
      id: item.id,
      originalName: normalizeMultipartFileName(item.originalName),
      mimeType: item.mimeType,
      sizeBytes: Number(item.sizeBytes),
      canPreview:
        item.mimeType === "application/pdf" ||
        item.mimeType.startsWith("image/") ||
        item.mimeType.startsWith("audio/"),
    })),
    mentionedUserIds: row.mentions.map((item) => item.mentionedUserId),
    context,
    createdAt: row.createdAt.toISOString(),
  };
}
