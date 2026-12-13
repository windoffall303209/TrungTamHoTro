import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { SystemService, type SystemSettings } from "./system.service.js";
import { AiProviderService, type AiProviderConfig, type AiProviderType } from "../ai/providers/ai-provider.service.js";
import { AllowDuringMaintenance } from "../../core/decorators/allow-during-maintenance.decorator.js";

class ConfigureAiTaskDto {
  @IsOptional() @IsString() @MaxLength(200) contextProviderId?: string;
  @IsIn(["SCAN_IMAGE", "GENERATE_EXAM", "DOCUMENT_CONTEXT", "DOCUMENT_QA", "LECTURE_QA", "LECTURE_VIDEO", "LECTURE_TTS", "GRADING_ASSIST", "TUTOR_ASSIST"]) task!: "SCAN_IMAGE" | "GENERATE_EXAM" | "DOCUMENT_CONTEXT" | "DOCUMENT_QA" | "LECTURE_QA" | "LECTURE_VIDEO" | "LECTURE_TTS" | "GRADING_ASSIST" | "TUTOR_ASSIST";
  @IsString() @MinLength(1) @MaxLength(200) providerId!: string;
  @IsString() @MinLength(1) @MaxLength(200) model!: string;
}

class UpdateSettingsDto { @IsOptional() @IsString() @MinLength(2) @MaxLength(150) centerName?: string; @IsOptional() @IsString() @MaxLength(64) timezone?: string; @IsOptional() @IsString() @MaxLength(32) locale?: string; @IsOptional() @IsInt() @Min(1) @Max(500) maxFileSizeMb?: number; @IsOptional() @IsInt() @Min(100) @Max(1_000_000) storageQuotaMb?: number; @IsOptional() @IsArray() @IsString({ each: true }) allowedMimeTypes?: string[]; @IsOptional() @IsString() @MaxLength(191) notificationSender?: string; @IsOptional() @IsBoolean() maintenanceMode?: boolean; @IsOptional() @IsBoolean() learnerEmailNotificationsEnabled?: boolean; @IsOptional() @IsInt() @Min(1) @Max(20) aiTutorMaxPerQuestion?: number; @IsOptional() @IsInt() @Min(1) @Max(200) aiTutorMaxPerExam?: number; @IsOptional() @IsInt() @Min(1) @Max(100) aiMaterialQaMaxPerMaterial?: number; @IsOptional() @IsInt() @Min(1) @Max(500) aiMaterialQaMaxPerDay?: number; @IsOptional() @IsInt() @Min(1) @Max(100) aiLectureQaMaxPerLecture?: number; @IsOptional() @IsInt() @Min(1) @Max(500) aiLectureQaMaxPerDay?: number }
class AiApiKeySlotInputDto {
  @IsOptional() @IsString() @MaxLength(100) id?: string;
  @IsOptional() @IsString() @MaxLength(80) label?: string;
  @IsOptional() @IsString() @MaxLength(1000) apiKey?: string;
}
class ConfigureAiProviderDto {
  @IsOptional() @IsString() id?: string;
  @IsIn(["GEMINI", "NVIDIA_NIM", "OPENAI", "ELEVENLABS", "CUSTOM"]) provider!: AiProviderType;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsString() @MinLength(1) @MaxLength(200) model!: string;
  @IsOptional() @IsString() @MaxLength(1000) baseUrl?: string;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(1000) apiKey?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => AiApiKeySlotInputDto) apiKeys?: AiApiKeySlotInputDto[];
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}

@ApiTags("System") @Controller("system")
/** Quản lý cài đặt hệ thống, nhà cung cấp và phân công tác vụ AI. */
export class SystemController {
  constructor(
    private readonly system: SystemService,
    private readonly aiProviders: AiProviderService,
  ) {}
  /** Đọc cấu hình hệ thống hiện hành. */
  @Get("settings") @RequirePermissions("system:configure") getSettings(): Promise<SystemSettings> { return this.system.getSettings(); }
  /** Cập nhật trực tiếp cấu hình hiện hành và ghi audit log. */
  @Patch("settings") @AllowDuringMaintenance() @RequirePermissions("system:configure") updateSettings(@Body() input: UpdateSettingsDto, @CurrentSession() session: AuthenticatedSession): Promise<SystemSettings> { return this.system.updateSettings(input, session.user.id); }
  /** Trả catalog model/endpoint mặc định của các nhà cung cấp AI. */
  @Get("ai-providers/catalog") @RequirePermissions("system:configure") getAiProviderCatalog(): ReturnType<AiProviderService["getCatalog"]> { return this.aiProviders.getCatalog(); }
  /** Trả phân công provider/model cho các tác vụ AI. */
  @Get("ai-tasks") @RequirePermissions("system:configure") getAiTasks(): ReturnType<AiProviderService["getTaskConfigs"]> { return this.aiProviders.getTaskConfigs(); }
  /** Chỉ quản trị viên được đổi model thực thi tác vụ. */
  @Post("ai-tasks") @RequirePermissions("system:configure") saveAiTask(@Body() input: ConfigureAiTaskDto, @CurrentSession() session: AuthenticatedSession): ReturnType<AiProviderService["configureTask"]> { return this.aiProviders.configureTask(input.task, input, session.user.id); }
  /** Liệt kê cấu hình AI ở dạng đã che API key. */
  @Get("ai-providers") @RequirePermissions("system:configure") listAiProviders(): Promise<AiProviderConfig[]> { return this.aiProviders.list(); }
  /** Tạo/cập nhật provider AI và mã hóa API key trước khi lưu. */
  @Post("ai-providers") @RequirePermissions("system:configure") configureAiProvider(@Body() input: ConfigureAiProviderDto, @CurrentSession() session: AuthenticatedSession): Promise<AiProviderConfig> { return this.aiProviders.configure(input, session.user.id); }
  /** Gọi thử provider với request sức khỏe và lưu trạng thái kết nối. */
  @Post("ai-providers/:providerId/test") @RequirePermissions("system:configure") testAiProvider(@Param("providerId") id: string, @CurrentSession() session: AuthenticatedSession): Promise<AiProviderConfig> { return this.aiProviders.test(id, session.user.id); }
  /** Tải danh sách model provider hiện công bố; Gemini dùng models.list, provider khác dùng OpenAI-compatible /models. */
  @Get("ai-providers/:providerId/models") @RequirePermissions("system:configure") discoverAiProviderModels(@Param("providerId") id: string): ReturnType<AiProviderService["listModels"]> { return this.aiProviders.listModels(id); }
  /** Xóa cấu hình AI và secret liên quan. */
  @Delete("ai-providers/:providerId") @RequirePermissions("system:configure") async removeAiProvider(@Param("providerId") id: string, @CurrentSession() session: AuthenticatedSession): Promise<{ removed: true }> { await this.aiProviders.remove(id, session.user.id); return { removed: true }; }
}
