import { BadRequestException, Body, Controller, Get, Header, Optional, Param, Patch, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedSession } from "../../auth/auth.service.js";
import { CurrentSession } from "../../../core/decorators/current-session.decorator.js";
import { RequirePermissions } from "../../../core/decorators/require-permissions.decorator.js";
import { AskExamTutorDto } from "../../ai/tutors/tutor.dto.js";
import { SaveAnswerDto, SubmitAttemptDto } from "./attempt.dto.js";
import type { ExamAttempt, ExamAttemptTutorState, ExamTutorAskResult, LearnerResult } from "../../../shared/types/learning.types.js";
import { AiExamTutorService } from "../../ai/tutors/ai-exam-tutor.service.js";
import { ExamService } from "../exam.service.js";

@ApiTags("Attempt")
@Controller()
/** Lượt làm bài và kết quả học viên. */
export class AttemptController {
  constructor(
    private readonly exams: ExamService,
    @Optional() private readonly examTutor?: AiExamTutorService,
  ) {}

  @Post("learner/exams/:examId/attempts") @RequirePermissions("exam:view")
  /** Mở hoặc tiếp tục lượt thi hợp lệ cho học viên. */
  startAttempt(@Param("examId") examId: string, @CurrentSession() session: AuthenticatedSession): Promise<ExamAttempt> { return this.exams.startAttempt(examId, session.user.id); }

  @Patch("learner/exam-attempts/:attemptId/answers") @RequirePermissions("exam:view")
  /** Lưu tạm đáp án khi lượt thi vẫn đang mở và thuộc học viên. */
  saveAnswer(@Param("attemptId") attemptId: string, @Body() input: SaveAnswerDto, @CurrentSession() session: AuthenticatedSession): Promise<ExamAttempt> { return this.exams.saveAnswer(attemptId, input.questionId, input.answers, session.user.id); }

  @Post("learner/exam-attempts/:attemptId/submit") @RequirePermissions("exam:view")
  /** Chốt lượt thi, tự chấm phần hỗ trợ được và chuyển trạng thái phù hợp. */
  submitAttempt(@Param("attemptId") attemptId: string, @Body() input: SubmitAttemptDto, @CurrentSession() session: AuthenticatedSession): Promise<ExamAttempt> { return this.exams.submitAttemptWithAnswers(attemptId, session.user.id, input.answers ?? []); }

  @Get("learner/exam-attempts/:attemptId/ai-tutor") @RequirePermissions("exam:view")
  @Header("Cache-Control", "no-store")
  /** Nạp cấu hình gợi ý mẫu, hạn mức còn lại và lịch sử chat dẫn dắt theo từng câu của lượt làm bài. */
  getAttemptTutorState(@Param("attemptId") attemptId: string, @CurrentSession() session: AuthenticatedSession): Promise<ExamAttemptTutorState> {
    if (!this.examTutor) throw new BadRequestException("Dịch vụ gia sư AI chưa được khởi tạo.");
    return this.examTutor.getAttemptTutorState(attemptId, session.user.id);
  }

  @Post("learner/exam-attempts/:attemptId/questions/:questionId/ai-tutor") @RequirePermissions("exam:view")
  @Header("Cache-Control", "no-store")
  /** Gửi câu hỏi gợi ý mẫu hoặc câu hỏi tự nhập của học viên để nhận hướng dẫn Socratic cho đúng câu đang làm. */
  askAttemptQuestionTutor(
    @Param("attemptId") attemptId: string,
    @Param("questionId") questionId: string,
    @Body() input: AskExamTutorDto,
    @CurrentSession() session: AuthenticatedSession,
  ): Promise<ExamTutorAskResult> {
    if (!this.examTutor) throw new BadRequestException("Dịch vụ gia sư AI chưa được khởi tạo.");
    return this.examTutor.askQuestionTutor(attemptId, questionId, session.user.id, input);
  }

  @Get("learner/attempts/:attemptId/result") @RequirePermissions("exam:view")
  /** Trả kết quả một lượt thi thuộc học viên hiện tại. */
  getAttempt(@Param("attemptId") attemptId: string, @CurrentSession() session: AuthenticatedSession): Promise<LearnerResult> { return this.exams.getLearnerResult(attemptId, session.user.id); }

  @Get("learner/results") @RequirePermissions("exam:view")
  /** Liệt kê toàn bộ kết quả thi của học viên hiện tại. */
  listLearnerResults(@CurrentSession() session: AuthenticatedSession): Promise<LearnerResult[]> { return this.exams.listLearnerResults(session.user.id); }
}
