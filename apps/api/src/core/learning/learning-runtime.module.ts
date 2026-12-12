import { Module } from "@nestjs/common";
import { SystemModule } from "../../modules/system/system.module.js";
import { LearningRuntimeService } from "./learning-runtime.service.js";

/** Chia sẻ context học tập và kho dữ liệu trong bộ nhớ giữa các module. */
@Module({
  imports: [SystemModule],
  providers: [LearningRuntimeService],
  exports: [LearningRuntimeService],
})
export class LearningRuntimeModule {}
