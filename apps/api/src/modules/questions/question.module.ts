import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { AiProviderModule } from "../ai/providers/provider.module.js";
import { QuestionController } from "./question.controller.js";
import { QuestionService } from "./question.service.js";

/** Quản lý ngân hàng câu hỏi và nhận dạng đề. */
@Module({
  imports: [LearningRuntimeModule, AiProviderModule],
  controllers: [QuestionController],
  providers: [QuestionService],
  exports: [QuestionService],
})
export class QuestionModule {}
