import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { SystemModule } from "../system/system.module.js";
import { MaterialController } from "./material.controller.js";
import { MaterialService } from "./material.service.js";
import { AiMaterialTutorService } from "../ai/tutors/ai-material-tutor.service.js";

/** Quản lý học liệu và trợ giảng theo tài liệu. */
@Module({
  imports: [LearningRuntimeModule, SystemModule],
  controllers: [MaterialController],
  providers: [MaterialService, AiMaterialTutorService],
  exports: [MaterialService, AiMaterialTutorService],
})
export class MaterialModule {}
