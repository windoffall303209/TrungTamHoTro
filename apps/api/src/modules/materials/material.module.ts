import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { SystemModule } from "../system/system.module.js";
import { MaterialController } from "./material.controller.js";
import { MaterialService } from "./material.service.js";
import { AiMaterialTutorService } from "../ai/tutors/ai-material-tutor.service.js";
import { LectureVideoController } from "./lecture-video/lecture-video.controller.js";
import { LectureVideoService } from "./lecture-video/lecture-video.service.js";

/** Quản lý học liệu, tạo video bài giảng AI và trợ giảng theo tài liệu. */
@Module({
  imports: [LearningRuntimeModule, SystemModule],
  controllers: [MaterialController, LectureVideoController],
  providers: [MaterialService, AiMaterialTutorService, LectureVideoService],
  exports: [MaterialService, AiMaterialTutorService, LectureVideoService],
})
export class MaterialModule {}
