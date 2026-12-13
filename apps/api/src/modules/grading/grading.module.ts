import { Module } from "@nestjs/common";
import { AssignmentModule } from "../assignments/assignment.module.js";
import { SystemModule } from "../system/system.module.js";
import { AssignmentGradingController } from "./assignment-grading.controller.js";
import { AiGradingStoreService } from "../ai/grading/ai-grading-store.service.js";
import { AiGradingAssistService } from "../ai/grading/ai-grading-assist.service.js";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { GradingController } from "./grading.controller.js";
import { GradingService } from "./grading.service.js";

/** Chấm thi, phúc khảo, bảng điểm và gợi ý chấm bài tự luận. */
@Module({
  imports: [LearningRuntimeModule, AssignmentModule, SystemModule],
  controllers: [GradingController, AssignmentGradingController],
  providers: [GradingService, AiGradingStoreService, AiGradingAssistService],
  exports: [GradingService],
})
export class GradingModule {}
