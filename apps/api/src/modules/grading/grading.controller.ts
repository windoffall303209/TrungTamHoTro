import { Body, Controller, Get, Param, Patch, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../core/decorators/require-permissions.decorator.js";
import { GradeAttemptDto } from "./grading.dto.js";
import type { ExamAttempt, ExamAttemptReview } from "../../shared/types/learning.types.js";
import { GradingService } from "./grading.service.js";
import { assertInstructorMutation } from "../exams/exam.policy.js";

@ApiTags("Grading")
@Controller()
/** Danh sách bài làm và chấm thi. */
export class GradingController {
  constructor(
    private readonly grading: GradingService,
  ) {}

  @Get("instructor/exam-attempts") @RequirePermissions("exam:manage")
  /** Liệt kê lượt thi trong các lớp giảng viên phụ trách, có thể lọc theo đề. */
  listAttempts(@CurrentSession() session: AuthenticatedSession, @Query("examId") examId?: string): Promise<ExamAttempt[]> {
    assertInstructorMutation(session);
    return this.grading.listAttempts(examId, session.user.id);
  }

  @Get("instructor/exam-attempts/:attemptId/review") @RequirePermissions("exam:manage")
  /** Trả đề, đáp án và điểm từng câu để giảng viên chấm trong đúng phạm vi lớp. */
  reviewAttempt(@Param("attemptId") attemptId: string, @CurrentSession() session: AuthenticatedSession): Promise<ExamAttemptReview> {
    assertInstructorMutation(session);
    return this.grading.getAttemptReview(attemptId, session.user.id);
  }

  @Patch("instructor/exam-attempts/:attemptId/grade") @RequirePermissions("exam:manage")
  /** Chấm hoặc sửa điểm lượt thi và ghi lý do hiệu chỉnh vào lịch sử. */
  gradeAttempt(@Param("attemptId") attemptId: string, @Body() input: GradeAttemptDto, @CurrentSession() session: AuthenticatedSession): Promise<ExamAttempt> {
    assertInstructorMutation(session);
    return this.grading.gradeAttempt(attemptId, input.score, input.feedback, input.correctionReason, session.user.id, input.questionScores);
  }
}
