import { Injectable, Optional } from "@nestjs/common";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { ExamAttempt, ExamAttemptReview } from "../../shared/types/learning.types.js";
import * as grading_ops from "./exam-grading.js";

/** Chấm điểm và xem lại bài thi. */
@Injectable()
export class GradingService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Liệt kê lượt thi trong phạm vi lớp giảng viên phụ trách. */
  async listAttempts(examId: string | undefined, actorId: string): Promise<ExamAttempt[]> {
    return await grading_ops.listAttempts(this.runtime.context, examId, actorId);
  }

  /** Trả đầy đủ đề, bài làm và điểm từng câu sau khi xác minh phạm vi giảng viên. */
  async getAttemptReview(attemptId: string, actorId: string): Promise<ExamAttemptReview> {
    return await grading_ops.getAttemptReview(this.runtime.context, attemptId, actorId);
  }

  /** Ghi điểm thủ công/hiệu chỉnh, bắt buộc lý do khi đổi điểm và cập nhật điểm hiện hành. */
  async gradeAttempt(
    attemptId: string,
    score: number,
    feedback: string,
    correctionReason: string | undefined,
    graderId: string,
    questionScores?: Array<{ questionId: string; score: number }>,
  ): Promise<ExamAttempt> {
    return await grading_ops.gradeAttempt(
      this.runtime.context,
      attemptId,
      score,
      feedback,
      correctionReason,
      graderId,
      questionScores,
    );
  }
}
