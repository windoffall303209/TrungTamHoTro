import { Body, Controller, Get, Header, Param, Patch, Post, Query } from "@nestjs/common";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { AssignmentService, type AssignmentSubmissionView, type GradebookResponse } from "../assignments/assignment.service.js";
import { GradeAssignmentDto, GradingAiRequestDto, GradingAiStatusQueryDto } from "./assignment-grading.dto.js";
import { AiGradingAssistService } from "../ai/grading/ai-grading-assist.service.js";

/** Chấm bài tự luận, lấy gợi ý AI và tổng hợp bảng điểm. */
@Controller()
export class AssignmentGradingController {
  constructor(private readonly academic: AssignmentService, private readonly gradingAi: AiGradingAssistService) {}

  @Patch("instructor/assignment-submissions/:submissionId/grade")
  @RequirePermissions("exam:manage")
  /** Chấm bài theo rubric và lưu phản hồi giảng viên. */
  grade(
    @Param("submissionId") submissionId: string,
    @Body() input: GradeAssignmentDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<AssignmentSubmissionView> {
    return this.academic.gradeSubmission(
      submissionId,
      input.rubricScores,
      input.feedback ?? "",
      input.expectedSubmissionRevision,
      input.correctionReason,
      session,
    );
  }

  @Post("instructor/assignment-submissions/:submissionId/ai-suggestion")
  @Header("Cache-Control", "no-store")
  @RequirePermissions("exam:manage")
  /** Sinh hoặc phát lại gợi ý riêng; service xác thực giảng viên/lớp và không tự lưu điểm. */
  suggestGrading(
    @Param("submissionId") submissionId: string,
    @Body() input: GradingAiRequestDto,
    @CurrentSession() session: AuthenticatedSession,
  ): ReturnType<AiGradingAssistService["suggest"]> {
    return this.gradingAi.suggest(submissionId, input.expectedSubmissionRevision, input.language, session);
  }

  @Get("instructor/assignment-submissions/:submissionId/ai-suggestion")
  @Header("Cache-Control", "no-store")
  @RequirePermissions("exam:manage")
  /** Đọc trạng thái/kết quả đã lưu có kiểm tra quyền, tuyệt đối không gọi AI từ GET. */
  gradingSuggestionStatus(
    @Param("submissionId") submissionId: string,
    @Query() query: GradingAiStatusQueryDto,
    @CurrentSession() session: AuthenticatedSession,
  ): ReturnType<AiGradingAssistService["inspect"]> {
    return this.gradingAi.inspect(submissionId, query.expectedSubmissionRevision, query.language, session);
  }

  @Get("academic/classes/:classId/gradebook")
  @RequirePermissions("class:view")
  /** Tổng hợp điểm thi và bài tập theo từng học viên trong lớp. */
  gradebook(
    @Param("classId") classId: string,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<GradebookResponse> {
    return this.academic.gradebook(classId, session);
  }
}
