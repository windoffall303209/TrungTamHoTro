import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Patch,
  Post,
  type MessageEvent,
  Query,
  Sse,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { ApiTags } from "@nestjs/swagger";
<<<<<<< HEAD:apps/api/src/learning/chat.controller.ts
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../auth/current-session.decorator.js";
import { RequireAuthentication, RequirePermissions } from "../auth/require-permissions.decorator.js";
import {
  AppealChatRecallDto,
  BlockUserDto,
  EditChatMessageDto,
  MuteConversationDto,
  OpenClassConversationDto,
  OpenDirectConversationDto,
  ReportChatMessageDto,
  ResolveChatReportDto,
  SendChatMessageDto,
  ToggleChatReactionDto,
} from "./chat.dto.js";
=======
import type { AuthenticatedSession } from "../../../auth/auth.service.js";
import { CurrentSession } from "../../../auth/current-session.decorator.js";
import { RequireAuthentication } from "../../../auth/require-permissions.decorator.js";
import { MuteConversationDto, OpenClassConversationDto, OpenDirectConversationDto, SendChatMessageDto } from "./chat.dto.js";
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.controller.ts
import { ChatService } from "./chat.service.js";
import type {
  ChatConversationView,
  ChatDirectoryEntry,
  ChatMessagePage,
  ChatMessageView,
  ChatReportView,
} from "./chat.types.js";
import type { Observable } from "rxjs";
import { isInlineSafeMime, USER_FILE_CSP } from "../../../infrastructure/file-signature.js";

@ApiTags("Chat")
@Controller("chat")
@RequireAuthentication()
/** API danh bạ, hội thoại riêng/lớp và trạng thái đã đọc. */
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /** Tìm người dùng trong phạm vi quan hệ lớp hiện tại. */
  @Get("directory") directory(
    @CurrentSession() session: AuthenticatedSession,
    @Query("q") query = "",
  ): Promise<ChatDirectoryEntry[]> {
    return this.chat.directory(session, query);
  }

  /** Mốc cập nhật mới nhất của các hội thoại để giao diện tự tải lại danh sách khi có tin mới. */
  @Get("conversations/updates") conversationUpdates(
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ latestUpdatedAt?: string }> {
    return this.chat.latestConversationUpdate(session);
  }

  /** Liệt kê hội thoại của tài khoản hiện tại. */
  @Get("conversations") listConversations(
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatConversationView[]> {
    return this.chat.listConversations(session);
  }

  /** Mở hội thoại riêng idempotent với một liên hệ hợp lệ. */
  @Post("conversations/direct") openDirect(
    @Body() input: OpenDirectConversationDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatConversationView> {
    return this.chat.openDirect(session, input.userId);
  }

  /** Mở hoặc tham gia hội thoại lớp theo membership thực tế. */
  @Post("conversations/class") openClass(
    @Body() input: OpenClassConversationDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatConversationView> {
    return this.chat.openClass(session, input.classId);
  }

  /** Đọc một trang lịch sử tin nhắn. */
  @Get("conversations/:conversationId/messages") listMessages(
    @Param("conversationId") conversationId: string,
    @CurrentSession() session: AuthenticatedSession,
    @Query("before") before?: string,
    @Query("limit") limit?: string,
  ): Promise<ChatMessagePage> {
    return this.chat.listMessages(
      conversationId,
      session,
      before,
      limit ? Number(limit) : 40,
    );
  }

  /** Giữ kết nối SSE để nhận tin mới và đồng bộ nhiều thiết bị không cần polling trang. */
  @Sse("conversations/:conversationId/events")
  events(
    @Param("conversationId") conversationId: string,
    @CurrentSession() session: AuthenticatedSession,
<<<<<<< HEAD:apps/api/src/learning/chat.controller.ts
  ): Observable<MessageEvent> {
    return this.chat.watchMessages(conversationId, session);
=======
    @Headers("last-event-id") lastEventId?: string,
  ): Observable<{ data: ChatMessageView; id: string }> {
    return this.chat.watchMessages(conversationId, session, lastEventId);
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.controller.ts
  }

  /** Tìm nội dung trong một hội thoại thuộc phạm vi truy cập. */
  @Get("conversations/:conversationId/search") searchMessages(
    @Param("conversationId") conversationId: string,
    @Query("q") query: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatMessageView[]> {
    return this.chat.searchMessages(conversationId, query, session);
  }

  /** Gửi văn bản hoặc trả lời một tin nhắn với khóa idempotency từ client. */
  @Post("conversations/:conversationId/messages")
  @UseInterceptors(
    FilesInterceptor("files", 5, {
      limits: { files: 5, fileSize: 10 * 1024 * 1024 },
    }),
  )
  sendMessage(
    @Param("conversationId") conversationId: string,
    @Body() input: SendChatMessageDto,
    @UploadedFiles()
    files: Array<{
      originalname: string;
      mimetype: string;
      size: number;
      buffer: Buffer;
    }> = [],
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    if (files.some((file) => !file.buffer))
      throw new BadRequestException("Không đọc được dữ liệu tệp chat.");
    return this.chat.sendMessage(
      conversationId,
      input,
      files.map((file) => ({
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        buffer: file.buffer,
      })),
      session,
    );
  }

  /** Đồng bộ mốc đã đọc cho hội thoại. */
  @Patch("conversations/:conversationId/read") markRead(
    @Param("conversationId") conversationId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ readAt: string }> {
    return this.chat.markRead(conversationId, session);
  }

  /** Tắt hoặc bật lại thông báo riêng cho hội thoại hiện tại. */
  @Patch("conversations/:conversationId/mute") mute(
    @Param("conversationId") conversationId: string,
    @Body() input: MuteConversationDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ mutedUntil?: string }> {
    return this.chat.muteConversation(
      conversationId,
      input.mutedUntil,
      session,
    );
  }

<<<<<<< HEAD:apps/api/src/learning/chat.controller.ts
  /** Người gửi sửa nội dung tin nhắn của mình. */
  @Patch("messages/:messageId") edit(
    @Param("messageId") messageId: string,
    @Body() input: EditChatMessageDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    return this.chat.editMessage(messageId, input.content, session);
  }

  /** Người gửi thu hồi tin nhắn của mình. */
  @Delete("messages/:messageId") recall(
    @Param("messageId") messageId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    return this.chat.recallMessage(messageId, session);
  }

  /** Bật hoặc tắt một biểu tượng cảm xúc trên tin nhắn. */
  @Post("messages/:messageId/reactions") react(
    @Param("messageId") messageId: string,
    @Body() input: ToggleChatReactionDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    return this.chat.toggleReaction(messageId, input.emoji, session);
  }

  /** Quản lý xem báo cáo tin nhắn đang chờ hoặc đã xử lý. */
  @Get("reports") @RequirePermissions("class:manage") reports(
    @Query("view") view?: string,
  ): Promise<ChatReportView[]> {
    return this.chat.listReports(view === "DONE" ? "DONE" : "OPEN");
  }

  /** Quản lý thu hồi tin vi phạm hoặc bỏ qua báo cáo. */
  @Patch("reports/:reportId") @RequirePermissions("class:manage") resolveReport(
    @Param("reportId") reportId: string,
    @Body() input: ResolveChatReportDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ id: string; status: string }> {
    return input.action === "RESTORE" || input.action === "UPHOLD"
      ? this.chat.resolveAppeal(reportId, input.action, input.note, session)
      : this.chat.resolveReport(reportId, input.action, input.note, session);
  }

  /** Người gửi kháng nghị tin nhắn bị quản lý thu hồi. */
  @Post("messages/:messageId/appeal") appealRecall(
    @Param("messageId") messageId: string,
    @Body() input: AppealChatRecallDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ChatMessageView> {
    return this.chat.appealRecall(messageId, input.reason, session);
  }

  /** Báo cáo một tin nhắn trong hội thoại đang xem. */
  @Post("messages/:messageId/report") report(
    @Param("messageId") messageId: string,
    @Body() input: ReportChatMessageDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ id: string; status: string }> {
    return this.chat.reportMessage(messageId, input.reason, session);
  }

  /** Chặn một người dùng để dừng gửi tin riêng hai chiều. */
  @Post("blocks") block(
    @Body() input: BlockUserDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ blockedUserId: string }> {
    return this.chat.blockUser(input.userId, input.reason, session);
  }

  /** Bỏ chặn một người dùng. */
  @Delete("blocks/:userId") unblock(
    @Param("userId") userId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ unblockedUserId: string }> {
    return this.chat.unblockUser(userId, session);
  }

=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.controller.ts
  /** Mở hoặc tải một tệp chat sau khi kiểm tra membership và thời điểm rời nhóm. */
  @Get("messages/:messageId/attachments/:attachmentId") @Header("Content-Security-Policy", USER_FILE_CSP) async attachment(
    @Param("messageId") messageId: string,
    @Param("attachmentId") attachmentId: string,
    @Query("action") action: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<StreamableFile> {
    const file = await this.chat.readAttachment(
      messageId,
      attachmentId,
      session,
    );
    const inline = action === "preview" && isInlineSafeMime(file.mimeType);
    return new StreamableFile(file.buffer, {
      type: file.mimeType,
      disposition: `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      length: file.buffer.length,
    });
  }
}
