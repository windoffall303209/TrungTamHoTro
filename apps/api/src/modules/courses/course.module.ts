import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { CourseService } from "./course.service.js";

/** Quản lý khóa học và phiên bản chương trình. */
@Module({
  imports: [LearningRuntimeModule],
  providers: [CourseService],
  exports: [CourseService],
})
export class CourseModule {}
