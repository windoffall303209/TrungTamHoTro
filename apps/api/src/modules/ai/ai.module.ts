import { Module } from "@nestjs/common";
import { SystemModule } from "../system/system.module.js";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { AiGenerationRequestService } from "./generation/ai-generation-request.service.js";
import { AiExamTutorService } from "./tutors/ai-exam-tutor.service.js";

/** Điều phối tạo đề AI chống trùng và dịch vụ gia sư AI trong đề thi. */
@Module({
  imports: [SystemModule, LearningRuntimeModule],
  providers: [AiGenerationRequestService, AiExamTutorService],
  exports: [AiGenerationRequestService, AiExamTutorService],
})
export class AiModule {}
