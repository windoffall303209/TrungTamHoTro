import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { ReportService } from "./report.service.js";

/** Tổng hợp báo cáo và thống kê. */
@Module({
  imports: [LearningRuntimeModule],
  providers: [ReportService],
  exports: [ReportService],
})
export class ReportModule {}
