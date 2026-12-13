import { Module } from "@nestjs/common";
import { SystemModule } from "../system/system.module.js";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { AiExamTutorService } from "./tutors/ai-exam-tutor.service.js";

/** Điều phối dịch vụ gia sư AI trong đề thi. */
@Module({
  imports: [SystemModule, LearningRuntimeModule],
  providers: [AiExamTutorService],
  exports: [AiExamTutorService],
})
export class AiModule {}
