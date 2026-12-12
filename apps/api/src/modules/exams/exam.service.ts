import { BadRequestException, Injectable, Optional } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { ScannedQuestionDraft } from "../ai/providers/ai-provider.service.js";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { ExamGenerationContext } from "../../core/learning/learning.shared.js";
import type { ExamAttempt, LearnerExamSummary, LearnerResult, LearningExam, LearningQuestion } from "../../shared/types/learning.types.js";
import * as attempts_ops from "./attempts/attempt.operations.js";
import * as exam_approval_ops from "./exam-approval.js";
import * as exam_editing_ops from "./exam-editing.js";
import * as exam_generation_ops from "./exam-generation.js";
import { listExamPage, type ExamPage, type ExamPageQuery } from "./exam-page.js";
import * as exams_ops from "./exam.operations.js";

/** Đề thi và lượt làm bài. */
@Injectable()
export class ExamService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Liệt kê đề theo vai trò và quan hệ lớp, không trả đề ngoài phạm vi giảng dạy/ghi danh. */
  async listExams(role: string, actorId: string): Promise<LearningExam[]> {
    return await exams_ops.listExams(this.runtime.context, role, actorId);
  }

  /** Phân trang đề tại database và giữ nguyên kiểm tra phạm vi lớp của người đang đăng nhập. */
  async listExamPage(role: string, actorId: string, query: ExamPageQuery): Promise<ExamPage> {
    return listExamPage(this.runtime.context, role, actorId, query);
  }

  /** Ghép đề đã công bố với số lượt và thời gian để tính trạng thái khả dụng cho học viên. */
  async listLearnerExamSummaries(
    classId: string | undefined,
    learnerId: string,
  ): Promise<LearnerExamSummary[]> {
    return await exams_ops.listLearnerExamSummaries(this.runtime.context, classId, learnerId);
  }

  /** Trả câu hỏi cho học viên theo thứ tự seed nếu xáo trộn và loại dữ liệu đáp án đúng. */
  async getExamQuestions(examId: string, learnerId: string): Promise<LearningQuestion[]> {
    return await exams_ops.getExamQuestions(this.runtime.context, examId, learnerId);
  }

  /** Xác minh giảng viên phụ trách rồi trả câu hỏi theo đúng thứ tự gốc của đề. */
  async getInstructorExamPreview(
    examId: string,
    instructorId: string,
  ): Promise<LearningQuestion[]> {
    return await exams_ops.getInstructorExamPreview(this.runtime.context, examId, instructorId);
  }

  /** Trả nội dung đề cho quản lý duyệt và ghi audit truy cập đáp án. */
  async getReviewerExamPreview(examId: string, actorId: string): Promise<LearningQuestion[]> {
    return await exams_ops.getReviewerExamPreview(this.runtime.context, examId, actorId);
  }

  /** Validate lịch/thang điểm/câu hỏi, giữ thứ tự chọn và tạo đề nháp cho lớp phụ trách. */
  async createExam(
    input: Omit<LearningExam, "id" | "status" | "version" | "questionScores" | "aiContext"> & {
      scoreAllocations?: Array<{ questionId: string; score: number }>;
    },
    actorId: string,
  ): Promise<LearningExam> {
    return await exam_editing_ops.createExam(this.runtime.context, input, actorId);
  }

  /** Thay nội dung đề DRAFT nguyên tử, tăng version và từ chối bản chỉnh sửa đã cũ. */
  async updateExam(
    examId: string,
    input: Omit<LearningExam, "id" | "status" | "version" | "questionScores" | "aiContext"> & {
      scoreAllocations?: Array<{ questionId: string; score: number }>;
      expectedVersion: number;
    },
    actorId: string,
  ): Promise<LearningExam> {
    return await exam_editing_ops.updateExam(this.runtime.context, examId, input, actorId);
  }

  /** Sửa câu trong đề nháp bằng bản sao riêng; giữ nguyên các đề đang dùng câu gốc. */
  async editExamQuestion(
    examId: string,
    questionId: string,
    input: {
      content: string;
      options: string[];
      correctAnswers: string[];
      expectedVersion: number;
    },
    actorId: string,
  ): Promise<LearningQuestion> {
    return await exam_editing_ops.editExamQuestion(
      this.runtime.context,
      examId,
      questionId,
      input,
      actorId,
    );
  }

  /** Kiểm tra đề hoàn chỉnh rồi tự công bố hoặc đưa vào hàng đợi duyệt theo cấu hình. */
  async submitExamForReview(
    examId: string,
    actorId: string,
    confirmQuestions = false,
    expectedVersion?: number,
    forcePublish = false,
  ): Promise<LearningExam> {
    return await exam_approval_ops.submitExamForReview(
      this.runtime.context,
      examId,
      actorId,
      confirmQuestions,
      expectedVersion,
      forcePublish,
    );
  }

  /** Kiểm tra ghi danh, cửa sổ thi, giới hạn lượt rồi tạo hoặc tiếp tục lượt đang làm. */
  async startAttempt(examId: string, learnerId: string): Promise<ExamAttempt> {
    return await attempts_ops.startAttempt(this.runtime.context, examId, learnerId);
  }

  /** Validate đáp án thuộc đề và upsert câu trả lời khi lượt thi còn trong hạn. */
  async saveAnswer(
    attemptId: string,
    questionId: string,
    answers: string[],
    learnerId: string,
  ): Promise<ExamAttempt> {
    return await attempts_ops.saveAnswer(
      this.runtime.context,
      attemptId,
      questionId,
      answers,
      learnerId,
    );
  }

  /** Lưu gộp đáp án cuối cùng rồi nộp bài; nếu quá hạn lưu thì vẫn chốt bài với đáp án trước hạn. */
  async submitAttemptWithAnswers(
    attemptId: string,
    learnerId: string,
    answers: Array<{ questionId: string; answers: string[] }> = [],
  ): Promise<ExamAttempt> {
    try {
      await attempts_ops.saveAnswers(this.runtime.context, attemptId, answers, learnerId);
    } catch (error) {
      if (
        !(error instanceof BadRequestException) ||
        error.message !== "Đã hết thời gian lưu câu trả lời."
      ) {
        throw error;
      }
    }
    return this.submitAttempt(attemptId, learnerId);
  }

  /** Chốt lượt thi nguyên tử, tự chấm câu khách quan và phát receipt chống nhầm lẫn. */
  async submitAttempt(
    attemptId: string,
    learnerId: string,
    trigger: "LEARNER" | "SYSTEM" = "LEARNER",
  ): Promise<ExamAttempt> {
    return await attempts_ops.submitAttempt(this.runtime.context, attemptId, learnerId, trigger);
  }

  /** Tìm lượt IN_PROGRESS quá hạn theo lô và nộp tự động bằng cùng logic submit. */
  async reconcileExpiredAttempts(limit = 100): Promise<number> {
    return await attempts_ops.reconcileExpiredAttempts(this.runtime.context, limit);
  }

  /** Đọc một lượt thi và ánh xạ đáp án từ Prisma hoặc kho nhớ. */
  async getAttempt(attemptId: string): Promise<ExamAttempt> {
    return await attempts_ops.getAttempt(this.runtime.context, attemptId);
  }

  /** Liệt kê kết quả đã nộp/chấm của học viên cùng trạng thái phúc khảo. */
  async listLearnerResults(learnerId: string): Promise<LearnerResult[]> {
    return await attempts_ops.listLearnerResults(this.runtime.context, learnerId);
  }

  /** Trả đúng kết quả thuộc học viên, từ chối truy cập chéo lượt thi. */
  async getLearnerResult(attemptId: string, learnerId: string): Promise<LearnerResult> {
    return await attempts_ops.getLearnerResult(this.runtime.context, attemptId, learnerId);
  }

  /** Thu thập tối đa sáu tệp đã công khai trong các lớp cùng môn mà giảng viên được phân công. */
  async getExamGenerationContext(
    classId: string,
    actorId: string,
    rawMaterialIds: string[] = [],
    skipMaterials = false,
  ): Promise<ExamGenerationContext> {
    return await exam_generation_ops.getExamGenerationContext(
      this.runtime.context,
      classId,
      actorId,
      rawMaterialIds,
      skipMaterials,
    );
  }

  /** Tìm đề đã hoàn tất theo khóa idempotency trước khi gọi lại provider AI. */
  async getGeneratedExamByRequest(
    clientRequestId: string,
    classId: string,
    actorId: string,
  ): Promise<LearningExam | undefined> {
    return await exam_generation_ops.getGeneratedExamByRequest(
      this.runtime.context,
      clientRequestId,
      classId,
      actorId,
    );
  }

  /** Lưu câu hỏi AI đã chuẩn hóa và đề nháp trong một giao dịch, tái dùng câu trùng đã xuất bản. */
  async createGeneratedExam(
    input: Omit<LearningExam, "id" | "status" | "version" | "questionIds">,
    questions: ScannedQuestionDraft[],
    courseId: string,
    generationContext: {
      mode: "COURSE_MATERIALS" | "WEB_SEARCH";
      materialIds: string[];
      sources: Array<{ title: string; url: string }>;
      providerId?: string;
      provider?: string;
      model?: string;
      warnings?: string[];
    },
    clientRequestId: string = randomUUID(),
    actorId: string,
  ): Promise<LearningExam> {
    return await exam_generation_ops.createGeneratedExam(
      this.runtime.context,
      input,
      questions,
      courseId,
      generationContext,
      clientRequestId,
      actorId,
    );
  }
}
