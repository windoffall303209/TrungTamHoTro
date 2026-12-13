import { Injectable, Optional } from "@nestjs/common";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { ExamAttempt, ExamAttemptReview, RegradeRequest } from "../../shared/types/learning.types.js";
import * as grading_ops from "./exam-grading.js";
import * as regrades_ops from "./regrade.js";

/** Chấm điểm và phúc khảo bài thi. */
@Injectable()
export class GradingService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Mở yêu cầu phúc khảo duy nhất cho lượt đã chấm và thông báo giảng viên. */
  async requestRegrade(
    attemptId: string,
    reason: string,
    learnerId: string,
  ): Promise<RegradeRequest> {
    return await regrades_ops.requestRegrade(this.runtime.context, attemptId, reason, learnerId);
  }

  /** Liệt kê hàng đợi phúc khảo trong đúng phạm vi lớp của giảng viên. */
  async listRegradeRequests(
    actorId: string,
    status?: RegradeRequest["status"],
  ): Promise<RegradeRequest[]> {
    return await regrades_ops.listRegradeRequests(this.runtime.context, actorId, status);
  }

  /** Nhả yêu cầu phúc khảo mình đang xử lý về hàng đợi. */
  async releaseRegrade(requestId: string, actorId: string): Promise<RegradeRequest> {
    return await regrades_ops.releaseRegrade(this.runtime.context, requestId, actorId);
  }

  /** Nhận xử lý một yêu cầu OPEN bằng cập nhật có điều kiện để chống hai người cùng nhận. */
  async claimRegrade(requestId: string, actorId: string): Promise<RegradeRequest> {
    return await regrades_ops.claimRegrade(this.runtime.context, requestId, actorId);
  }

  /** Kết thúc yêu cầu đã nhận; nếu chấp thuận thì cập nhật điểm hiện hành. */
  async resolveRegrade(
    requestId: string,
    input: {
      decision: "APPROVE" | "REJECT";
      resolution: string;
      score?: number;
      feedback?: string;
      questionScores?: Array<{ questionId: string; score: number }>;
    },
    actorId: string,
  ): Promise<RegradeRequest> {
    return await regrades_ops.resolveRegrade(this.runtime.context, requestId, input, actorId);
  }

  /** Liệt kê lượt thi trong phạm vi lớp giảng viên phụ trách. */
  async listAttempts(examId: string | undefined, actorId: string): Promise<ExamAttempt[]> {
    return await regrades_ops.listAttempts(this.runtime.context, examId, actorId);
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
