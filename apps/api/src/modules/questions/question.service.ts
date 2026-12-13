import { Injectable, Optional } from "@nestjs/common";
import type { PaginatedResult } from "../../shared/pagination/pagination.js";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { MaterialDownload, QuestionSummary, UploadedMaterialFile } from "../../core/learning/learning.shared.js";
import type { LearningQuestion, QuestionImportResult } from "../../shared/types/learning.types.js";
import * as questions_ops from "./question.operations.js";

/** Ngân hàng câu hỏi và ảnh đính kèm. */
@Injectable()
export class QuestionService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Lọc phiên bản câu hỏi mới nhất theo từ khóa, khóa học, loại, độ khó, tag và trạng thái. */
  async listQuestions(
    filters: string | questions_ops.QuestionListFilters,
    scope: questions_ops.QuestionScope,
  ): Promise<LearningQuestion[]> {
    return await questions_ops.listQuestions(this.runtime.context, filters, scope);
  }

  /** Phân trang phiên bản mới nhất mỗi family câu hỏi trực tiếp bằng SQL CTE trong phạm vi người gọi. */
  async listQuestionsPage(
    filters: questions_ops.QuestionPageFilters,
    scope: questions_ops.QuestionScope,
  ): Promise<PaginatedResult<LearningQuestion>> {
    return await questions_ops.listQuestionsPage(this.runtime.context, filters, scope);
  }

  /** Thống kê nhanh tổng câu hỏi, trắc nghiệm và tự luận theo từng khóa học trong phạm vi người gọi. */
  async getQuestionSummary(
    courseId: string | undefined,
    scope: questions_ops.QuestionScope,
  ): Promise<QuestionSummary> {
    return await questions_ops.getQuestionSummary(this.runtime.context, courseId, scope);
  }

  /** Validate nội dung/đáp án, tạo family câu hỏi và chọn trạng thái theo chế độ duyệt. */
  async createQuestion(
    input: Omit<LearningQuestion, "id" | "status" | "version">,
    authorId: string,
  ): Promise<LearningQuestion> {
    return await questions_ops.createQuestion(this.runtime.context, input, authorId);
  }

  /** Tạo version kế tiếp của câu hỏi thay vì sửa bản đã dùng, đồng thời chống nội dung trùng. */
  async updateQuestion(
    questionId: string,
    input: Omit<LearningQuestion, "id" | "status" | "version">,
    authorId: string,
  ): Promise<LearningQuestion> {
    return await questions_ops.updateQuestion(this.runtime.context, questionId, input, authorId);
  }

  /** Kiểm tra ảnh thật, lưu object mới và dọn ảnh cũ khi không còn version nào tham chiếu. */
  async uploadQuestionImage(
    questionId: string,
    upload: UploadedMaterialFile,
    actorId: string,
  ): Promise<LearningQuestion> {
    return await questions_ops.uploadQuestionImage(
      this.runtime.context,
      questionId,
      upload,
      actorId,
    );
  }

  /** Xóa liên kết ảnh của câu hỏi rồi dọn object nếu không còn tham chiếu. */
  async removeQuestionImage(questionId: string, actorId: string): Promise<LearningQuestion> {
    return await questions_ops.removeQuestionImage(this.runtime.context, questionId, actorId);
  }

  /** Cho người quản lý hoặc thành viên đề/lớp hợp lệ đọc ảnh câu hỏi mà không lộ object key. */
  async readQuestionImage(
    questionId: string,
    role: string,
    actorId: string,
  ): Promise<MaterialDownload> {
    return await questions_ops.readQuestionImage(this.runtime.context, questionId, role, actorId);
  }

  /** Nhập từng câu độc lập để lỗi một mục không hủy toàn bộ lô. */
  async importQuestions(
    inputs: Array<Omit<LearningQuestion, "id" | "status" | "version">>,
    authorId: string,
  ): Promise<QuestionImportResult[]> {
    return await questions_ops.importQuestions(this.runtime.context, inputs, authorId);
  }
}
