import { Module } from "@nestjs/common";
import { SystemModule } from "../system/system.module.js";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { AiGradingOperationsController } from "./operations/ai-grading-operations.controller.js";
import { AiGradingOperationsService } from "./operations/ai-grading-operations.service.js";
import { AiGenerationRequestService } from "./generation/ai-generation-request.service.js";
import { AiExamTutorService } from "./tutors/ai-exam-tutor.service.js";

/** Điều phối tạo đề, trợ giảng và đối soát tác vụ AI. */
@Module({
  imports: [SystemModule, LearningRuntimeModule],
  controllers: [AiGradingOperationsController],
  providers: [AiGradingOperationsService, AiGenerationRequestService, AiExamTutorService],
  exports: [AiGenerationRequestService, AiExamTutorService],
})
export class AiModule {}
