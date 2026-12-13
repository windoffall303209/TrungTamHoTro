import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { parseOptionalQueryInt, parseOptionalQueryString, parsePageQuery, type PaginatedResult } from "../../shared/pagination/pagination.js";
import { FileInterceptor } from "@nestjs/platform-express";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { fileContentDisposition, normalizeMultipartFileName } from "../../infrastructure/storage/file-transfer.js";
import { CreateQuestionDto, ImportQuestionsDto, UpdateQuestionDto } from "./question.dto.js";
import type { QuestionSummary } from "../../core/learning/learning.shared.js";
import type { LearningQuestion, QuestionImportResult } from "../../shared/types/learning.types.js";
import { AiProviderService, type QuestionScanResult } from "../ai/providers/ai-provider.service.js";
import { USER_FILE_CSP } from "../../shared/validation/file-signature.js";
import { QuestionService } from "./question.service.js";
import { assertInstructorMutation } from "../exams/exam.policy.js";

@ApiTags("Question")
@Controller()
/** Ngân hàng câu hỏi và quét đề. */
export class QuestionController {
  constructor(
    private readonly questions: QuestionService,
    private readonly aiProviders: AiProviderService,
  ) {}

  @Get("instructor/question-bank/questions") @RequirePermissions("question:view")
  /** Lọc ngân hàng câu hỏi và kiểm tra trạng thái query trước khi gọi service. */
  listQuestions(
    @CurrentSession() session: AuthenticatedSession,
    @Query("query") query?: string,
    @Query("courseId") courseId?: string,
    @Query("type") type?: string,
    @Query("difficulty") difficulty?: string,
    @Query("tag") tag?: string,
    @Query("status") status?: string,
  ): Promise<LearningQuestion[]> {
    const normalizedStatus = status?.trim().toUpperCase();
    if (normalizedStatus && normalizedStatus !== "DRAFT" && normalizedStatus !== "PENDING_REVIEW" && normalizedStatus !== "PUBLISHED") {
      throw new BadRequestException("Trạng thái câu hỏi phải là DRAFT, PENDING_REVIEW hoặc PUBLISHED.");
    }
    return this.questions.listQuestions({
      query,
      courseId,
      type,
      difficulty: difficulty ? Number(difficulty) : undefined,
      tag,
      status: normalizedStatus as LearningQuestion["status"] | undefined,
    }, { actorId: session.user.id, actorRole: session.roleCode });
  }

  @Get("instructor/question-bank/questions/summary") @RequirePermissions("question:view")
  /** Trả thống kê nhanh số lượng câu hỏi (tổng, trắc nghiệm, tự luận) theo khóa học trong phạm vi được phân công. */
  getQuestionSummary(@CurrentSession() session: AuthenticatedSession, @Query("courseId") rawCourseId?: string): Promise<QuestionSummary> {
    return this.questions.getQuestionSummary(parseOptionalQueryString(rawCourseId, "courseId", 191), { actorId: session.user.id, actorRole: session.roleCode });
  }

  @Get("instructor/question-bank/questions/page") @RequirePermissions("question:view")
  /** Phân trang ngân hàng câu hỏi trực tiếp từ DB bằng CTE phiên bản mới nhất mỗi family, giới hạn theo phân công. */
  listQuestionsPage(@Query() raw: Record<string, unknown>, @CurrentSession() session: AuthenticatedSession): Promise<PaginatedResult<LearningQuestion>> {
    const { page, pageSize } = parsePageQuery(raw, { pageSize: 10, maxPageSize: 100 });
    const query = parseOptionalQueryString(raw.query, "query", 255);
    const courseId = parseOptionalQueryString(raw.courseId, "courseId", 191);
    const type = parseOptionalQueryString(raw.type, "type", 64);
    const rawTypeGroup = parseOptionalQueryString(raw.typeGroup, "typeGroup", 32)?.toUpperCase();
    if (rawTypeGroup && rawTypeGroup !== "OBJECTIVE" && rawTypeGroup !== "ESSAY") {
      throw new BadRequestException("Tham số typeGroup không hợp lệ.");
    }
    const tag = parseOptionalQueryString(raw.tag, "tag", 191);
    const difficulty = parseOptionalQueryInt(raw.difficulty, "difficulty", 1, 3);
    const normalizedStatus = parseOptionalQueryString(raw.status, "status", 64)?.toUpperCase();
    if (normalizedStatus && normalizedStatus !== "DRAFT" && normalizedStatus !== "PENDING_REVIEW" && normalizedStatus !== "PUBLISHED") {
      throw new BadRequestException("Trạng thái câu hỏi phải là DRAFT, PENDING_REVIEW hoặc PUBLISHED.");
    }
    return this.questions.listQuestionsPage({
      query,
      courseId,
      type,
      typeGroup: rawTypeGroup as "OBJECTIVE" | "ESSAY" | undefined,
      difficulty,
      tag,
      status: normalizedStatus as LearningQuestion["status"] | undefined,
      page,
      pageSize,
    }, { actorId: session.user.id, actorRole: session.roleCode });
  }

  @Post("instructor/question-bank/questions") @RequirePermissions("question:manage")
  /** Tạo câu hỏi nháp hoặc tự duyệt theo cấu hình hệ thống. */
  createQuestion(@Body() input: CreateQuestionDto, @CurrentSession() session: AuthenticatedSession): Promise<LearningQuestion> { assertInstructorMutation(session); return this.questions.createQuestion(input, session.user.id); }

  @Patch("instructor/question-bank/questions/:questionId") @RequirePermissions("question:manage")
  /** Cập nhật nội dung/đáp án và kích hoạt lại quy trình duyệt khi cần. */
  updateQuestion(@Param("questionId") questionId: string, @Body() input: UpdateQuestionDto, @CurrentSession() session: AuthenticatedSession): Promise<LearningQuestion> { assertInstructorMutation(session); return this.questions.updateQuestion(questionId, input, session.user.id); }

  @Post("instructor/question-bank/questions/:questionId/image") @RequirePermissions("question:manage")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 8 * 1024 * 1024, files: 1 } }))
  /** Nhận ảnh minh họa câu hỏi, chuẩn hóa tên và để service kiểm tra định dạng thực. */
  uploadQuestionImage(
    @Param("questionId") questionId: string,
    @CurrentSession() session: AuthenticatedSession,
    @UploadedFile() file?: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ): Promise<LearningQuestion> {
    assertInstructorMutation(session);
    if (!file) throw new BadRequestException("Cần chọn một ảnh cho câu hỏi.");
    return this.questions.uploadQuestionImage(questionId, { originalName: normalizeMultipartFileName(file.originalname), mimeType: file.mimetype, size: file.size, buffer: file.buffer }, session.user.id);
  }

  @Delete("instructor/question-bank/questions/:questionId/image") @RequirePermissions("question:manage")
  /** Gỡ ảnh minh họa và dọn object liên quan. */
  removeQuestionImage(@Param("questionId") questionId: string, @CurrentSession() session: AuthenticatedSession): Promise<LearningQuestion> { assertInstructorMutation(session); return this.questions.removeQuestionImage(questionId, session.user.id); }

  @Get("question-bank/questions/:questionId/image") @RequirePermissions("exam:view") @Header("Content-Security-Policy", USER_FILE_CSP)
  /** Kiểm tra quyền theo ngữ cảnh đề/câu hỏi rồi stream ảnh nội tuyến. */
  async readQuestionImage(@Param("questionId") questionId: string, @CurrentSession() session: AuthenticatedSession): Promise<StreamableFile> {
    const image = await this.questions.readQuestionImage(questionId, session.roleCode, session.user.id);
    return new StreamableFile(image.buffer, { type: image.mimeType, disposition: fileContentDisposition("inline", image.fileName), length: image.buffer.length });
  }

  @Post("instructor/question-bank/questions/import") @RequirePermissions("question:manage")
  /** Nhập hàng loạt câu hỏi và trả kết quả riêng cho từng mục. */
  importQuestions(@Body() input: ImportQuestionsDto, @CurrentSession() session: AuthenticatedSession): Promise<QuestionImportResult[]> { assertInstructorMutation(session); return this.questions.importQuestions(input.questions, session.user.id); }

  @Post("instructor/question-bank/scan-image") @RequirePermissions("question:manage")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 12 * 1024 * 1024, files: 1 } }))
  /** Gửi ảnh đề sang nhà cung cấp AI đã chọn để trích xuất câu hỏi có cấu trúc. */
  async scanQuestionImage(
    @CurrentSession() session: AuthenticatedSession,
    @UploadedFile() file?: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    @Body("providerId") rawProviderId?: unknown,
  ): Promise<QuestionScanResult> {
    assertInstructorMutation(session);
    if (!file) throw new BadRequestException("Cần chọn ảnh đề thi để quét.");
    // Provider giảng viên chọn phải thuộc danh sách đang bật và có khóa; bỏ trống thì dùng phân công SCAN_IMAGE của admin.
    const providerId = typeof rawProviderId === "string" && rawProviderId.trim() ? rawProviderId.trim().slice(0, 191) : undefined;
    if (providerId && !(await this.aiProviders.list()).some((item) => item.id === providerId && item.enabled && item.hasApiKey))
      throw new BadRequestException("Nhà cung cấp AI đã chọn không còn khả dụng.");
    return this.aiProviders.scanImage({ providerId, fileName: normalizeMultipartFileName(file.originalname), mimeType: file.mimetype, buffer: file.buffer });
  }

  @Get("instructor/question-bank/ai-providers") @RequirePermissions("question:manage")
  /** Chỉ trả các AI provider đang bật và đã có khóa; tự động fallback sang provider khả dụng nếu chưa gán tác vụ riêng. */
  async listQuestionScanProviders(@CurrentSession() session: AuthenticatedSession, @Query("task") task?: string): Promise<Awaited<ReturnType<AiProviderService["list"]>>> {
    assertInstructorMutation(session);
    const allProviders = (await this.aiProviders.list()).filter((item) => item.enabled && item.hasApiKey);
    const config = (await this.aiProviders.getTaskConfigs())[task === "GENERATE_EXAM" ? "GENERATE_EXAM" : "SCAN_IMAGE"];
    if (config) {
      const matched = allProviders.filter((item) => item.id === config.providerId).map((item) => ({ ...item, model: config.model }));
      if (matched.length) return matched;
    }
    const defaultProvider = allProviders.find((item) => item.isDefault) ?? allProviders[0];
    return defaultProvider ? [defaultProvider] : allProviders;
  }

  @Get("instructor/question-bank/ai-providers/:providerId/models") @RequirePermissions("question:manage")
  /** Trả danh sách model thuộc provider để giảng viên chọn riêng cho lần tạo hoặc quét hiện tại. */
  async listQuestionProviderModels(@Param("providerId") providerId: string, @CurrentSession() session: AuthenticatedSession): ReturnType<AiProviderService["listModels"]> {
    assertInstructorMutation(session);
    const configs = Object.values(await this.aiProviders.getTaskConfigs());
    return configs.filter((item) => item.providerId === providerId).map((item) => ({ value: item.model, label: item.model, description: "Do quản trị viên cấu hình." }));
  }
}
