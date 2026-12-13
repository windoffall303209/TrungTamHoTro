import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { SupportService } from "./support.service.js";

/** Quản lý phiếu hỗ trợ và trao đổi. */
@Module({
  imports: [LearningRuntimeModule],
  providers: [SupportService],
  exports: [SupportService],
})
export class SupportModule {}
