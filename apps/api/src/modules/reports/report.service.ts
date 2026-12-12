import { Injectable, Optional } from "@nestjs/common";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { ExamAnalytics } from "../../shared/types/learning.types.js";
import * as analytics_ops from "./analytics.js";

/** Thống kê và xuất báo cáo đề thi. */
@Injectable()
export class ReportService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Phân tích phân bố điểm, tỷ lệ hoàn thành và hiệu suất câu hỏi trong phạm vi giảng viên. */
  async getExamAnalytics(
    input: { classId?: string; examId?: string; from?: string; to?: string },
    actorId: string,
  ): Promise<ExamAnalytics> {
    return await analytics_ops.getExamAnalytics(this.runtime.context, input, actorId);
  }

  /** Chuyển dữ liệu phân tích đề thi sang CSV có BOM để Excel đọc Unicode đúng. */
  async exportExamAnalytics(
    input: { classId?: string; examId?: string; from?: string; to?: string },
    actorId: string,
  ): Promise<Buffer> {
    return await analytics_ops.exportExamAnalytics(this.runtime.context, input, actorId);
  }
}
