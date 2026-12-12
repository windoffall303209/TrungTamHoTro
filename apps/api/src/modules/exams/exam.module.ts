import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { AiModule } from "../ai/ai.module.js";
import { SystemModule } from "../system/system.module.js";
import { ExamController } from "./exam.controller.js";
import { AttemptController } from "./attempts/attempt.controller.js";
import { ExamService } from "./exam.service.js";
import { ExamAttemptReconciliationService } from "./attempts/attempt-reconciliation.service.js";

/** Quản lý đề thi, lượt làm bài và đối soát bài hết giờ. */
@Module({
  imports: [LearningRuntimeModule, AiModule, SystemModule],
  controllers: [ExamController, AttemptController],
  providers: [ExamService, ExamAttemptReconciliationService],
  exports: [ExamService],
})
export class ExamModule {}
