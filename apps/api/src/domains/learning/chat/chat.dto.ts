import { Transform } from "class-transformer";
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { CHAT_REACTIONS } from "./chat.types.js";

/** Chuyển danh sách mention từ multipart JSON và giữ dữ liệu lỗi để lớp validation trả 400. */
function parseMentionedUserIds(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export class OpenDirectConversationDto {
  @IsString() @MinLength(1) @MaxLength(191) userId!: string;
}

export class OpenClassConversationDto {
  @IsString() @MinLength(1) @MaxLength(191) classId!: string;
}

export class SendChatMessageDto {
  @IsString() @MinLength(1) @MaxLength(100) clientMessageId!: string;
  @IsOptional() @IsString() @MaxLength(5_000) content?: string;
  @IsOptional() @IsString() @MaxLength(191) replyToId?: string;
  @IsOptional() @Transform(({ value }: { value: unknown }) => parseMentionedUserIds(value)) @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) mentionedUserIds?: string[];
  @IsOptional() @IsIn(["ASSIGNMENT", "EXAM", "MATERIAL"]) contextType?: "ASSIGNMENT" | "EXAM" | "MATERIAL";
  @IsOptional() @IsString() @MaxLength(191) contextId?: string;
}

export class MuteConversationDto {
  @IsOptional() @IsDateString() mutedUntil?: string;
}

export class ReportChatMessageDto {
  @IsString() @MinLength(5) @MaxLength(1000) reason!: string;
}
<<<<<<< HEAD:apps/api/src/learning/chat.dto.ts

export class BlockUserDto {
  @IsString() @MinLength(1) @MaxLength(191) userId!: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class EditChatMessageDto {
  @IsString() @MaxLength(5_000) content!: string;
}

export class ToggleChatReactionDto {
  @IsIn(CHAT_REACTIONS) emoji!: string;
}

export class ResolveChatReportDto {
  // RECALL/DISMISS cho báo cáo mới; RESTORE/UPHOLD cho kháng nghị của người gửi.
  @IsIn(["RECALL", "DISMISS", "RESTORE", "UPHOLD"]) action!: "RECALL" | "DISMISS" | "RESTORE" | "UPHOLD";
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class AppealChatRecallDto {
  @IsString() @MinLength(10) @MaxLength(1000) reason!: string;
}
=======
>>>>>>> 3fec6d1eadaeb5e586a1d78c28d3a5ab1d8866d5:apps/api/src/domains/learning/chat/chat.dto.ts
