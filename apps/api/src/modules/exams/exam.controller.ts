import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Optional,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { parseExamPageQuery, type ExamPage } from "./exam-page.js";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { AskInstructorPreviewTutorDto } from "../ai/tutors/tutor.dto.js";
import { CreateExamDto, UpdateExamDto } from "./exam.dto.js";
import { DraftAiExamDto } from "../ai/generation/generation.dto.js";
import type {
  ExamAttemptTutorState,
  ExamTutorTurn,
  LearnerExamSummary,
  LearningExam,
  LearningQuestion,
} from "../../shared/types/learning.types.js";
import { AiProviderService, type GeneratedExamDraft } from "../ai/providers/ai-provider.service.js";
import { AiExamTutorService } from "../ai/tutors/ai-exam-tutor.service.js";
import { EditExamQuestionDto } from "./exam.dto.js";
import { ExamService } from "./exam.service.js";
import { assertInstructorMutation } from "./exam.policy.js";

@ApiTags("Exam")
@Controller()
/** Tạo, chỉnh sửa và xem trước đề thi. */
export class ExamController {
  constructor(
    private readonly exams: ExamService,
    private readonly aiProviders: AiProviderService,
    @Optional() private readonly examTutor?: AiExamTutorService,
  ) {}

  @Get("exams/page") @RequirePermissions("exam:view")
  /** Trả trang đề có giới hạn, kiểm tra query ở server và phạm vi truy cập trong truy vấn DB. */
  listExamPage(@Query() query: Record<string, unknown>, @CurrentSession() session: AuthenticatedSession): Promise<ExamPage> {
    return this.exams.listExamPage(session.roleCode, session.user.id, parseExamPageQuery(query));
  }

  @Get("learner/classes/:classId/exams") @RequirePermissions("exam:view")
  /** Trả đề thi khả dụng và trạng thái lượt làm của học viên trong một lớp. */
  listLearnerExams(@Param("classId") classId: string, @CurrentSession() session: AuthenticatedSession): Promise<LearnerExamSummary[]> { return this.exams.listLearnerExamSummaries(classId, session.user.id); }

  @Get("learner/exams/:examId/questions") @RequirePermissions("exam:view")
  /** Lấy bộ câu hỏi theo thứ tự của lượt/học viên và không làm lộ đáp án. */
  getLearnerExamQuestions(@Param("examId") examId: string, @CurrentSession() session: AuthenticatedSession): Promise<LearningQuestion[]> { return this.exams.getExamQuestions(examId, session.user.id); }

  @Get("instructor/exams/:examId/preview") @RequirePermissions("exam:manage")
  /** Cho giảng viên phụ trách xem đề theo thứ tự gốc bất kể cấu hình xáo trộn. */
  getInstructorExamPreview(@Param("examId") examId: string, @CurrentSession() session: AuthenticatedSession): Promise<LearningQuestion[]> { assertInstructorMutation(session); return this.exams.getInstructorExamPreview(examId, session.user.id); }

  @Post("instructor/exams") @RequirePermissions("exam:manage")
  /** Tạo đề từ danh sách câu hỏi đã chọn và cấu hình thời gian/lượt làm. */
  createExam(@Body() input: CreateExamDto, @CurrentSession() session: AuthenticatedSession): Promise<LearningExam> { assertInstructorMutation(session); return this.exams.createExam(input, session.user.id); }

  @Patch("instructor/exams/:examId") @RequirePermissions("exam:manage")
  /** Chỉnh toàn bộ đề nháp bằng optimistic version để không ghi đè thay đổi đồng thời. */
  updateExam(@Param("examId") examId: string, @Body() input: UpdateExamDto, @CurrentSession() session: AuthenticatedSession): Promise<LearningExam> { assertInstructorMutation(session); return this.exams.updateExam(examId, input, session.user.id); }

  @Post("instructor/exams/ai-draft") @RequirePermissions("exam:manage")
  /** Sinh bản nháp danh sách câu hỏi bằng AI để giảng viên xem, chỉnh sửa nội dung và đáp án trước khi tạo bài tập. */
  async draftAiExam(
    @Body() input: DraftAiExamDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{
    courseId: string;
    providerId: string;
    provider: string;
    model: string;
    questions: GeneratedExamDraft["questions"];
    context: GeneratedExamDraft["context"];
    warnings: string[];
  }> {
    assertInstructorMutation(session);
    const seenTypes = new Set(input.distribution.map((item) => item.type));
    if (seenTypes.size !== input.distribution.length) {
      throw new BadRequestException("Mỗi loại câu hỏi chỉ được xuất hiện một lần trong ma trận.");
    }
    const totalQuestions = input.distribution.reduce((sum, item) => sum + item.count, 0);
    if (totalQuestions < 1 || totalQuestions > 50) {
      throw new BadRequestException("Tổng số câu hỏi AI phải từ 1 đến 50.");
    }
    const context = await this.exams.getExamGenerationContext(
      input.classId,
      session.user.id,
      input.materialIds,
      input.contextMode === "WEB_SEARCH",
    );
    const taskConfigs = await this.aiProviders.getTaskConfigs();
    let aiTask = taskConfigs["GENERATE_EXAM"];
    if (!aiTask) {
      const activeProviders = (await this.aiProviders.list()).filter(
        (item) =>
          item.enabled &&
          item.hasApiKey &&
          (item.provider === "GEMINI" || item.provider === "OPENAI" || item.provider === "CUSTOM"),
      );
      const fallback = activeProviders.find((item) => item.isDefault) ?? activeProviders[0];
      if (fallback) aiTask = { providerId: fallback.id, model: fallback.model };
      else aiTask = await this.aiProviders.resolveTask("GENERATE_EXAM");
    }
    const generated = await this.aiProviders.generateExamDraft({
      ...aiTask,
      courseName: context.courseName,
      courseDescription: context.courseDescription,
      focus: input.focus.trim(),
      difficulty: input.difficulty,
      language: input.language,
      distribution: input.distribution,
      contextMode: input.contextMode,
      sourceFiles: context.sourceFiles,
    });
    return {
      courseId: context.courseId,
      providerId: generated.providerId,
      provider: generated.provider,
      model: generated.model,
      questions: generated.questions,
      context: generated.context,
      warnings: generated.warnings,
    };
  }

  @Patch("instructor/exams/:examId/questions/:questionId") @RequirePermissions("exam:manage")
  /** Sửa bản câu hỏi riêng của đề nháp được phân công. */
  editExamQuestion(@Param("examId") examId: string, @Param("questionId") questionId: string, @Body() input: EditExamQuestionDto, @CurrentSession() session: AuthenticatedSession): Promise<LearningQuestion> { assertInstructorMutation(session); return this.exams.editExamQuestion(examId, questionId, input, session.user.id); }

  @Get("instructor/exams/:examId/ai-tutor") @RequirePermissions("exam:manage")
  @Header("Cache-Control", "no-store")
  /** Nạp cấu hình gợi ý mẫu và hạn mức gia sư AI cho chế độ làm thử của giảng viên. */
  getInstructorPreviewTutorState(
    @Param("examId") examId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ExamAttemptTutorState> {
    assertInstructorMutation(session);
    if (!this.examTutor) throw new BadRequestException("Dịch vụ gia sư AI chưa được khởi tạo.");
    return this.examTutor.getInstructorPreviewTutorState(examId, session.user.id);
  }

  @Post("instructor/exams/:examId/questions/:questionId/ai-tutor") @RequirePermissions("exam:manage")
  @Header("Cache-Control", "no-store")
  /** Trả lời dẫn dắt Socratic theo từng câu hỏi khi giảng viên làm thử đề có bật hỏi đáp AI. */
  askInstructorPreviewQuestionTutor(
    @Param("examId") examId: string,
    @Param("questionId") questionId: string,
    @Body() input: AskInstructorPreviewTutorDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<{ turn: ExamTutorTurn; maxPerQuestion: number; maxPerExam: number }> {
    assertInstructorMutation(session);
    if (!this.examTutor) throw new BadRequestException("Dịch vụ gia sư AI chưa được khởi tạo.");
    return this.examTutor.askInstructorPreviewTutor(examId, questionId, session.user.id, input);
  }
}
