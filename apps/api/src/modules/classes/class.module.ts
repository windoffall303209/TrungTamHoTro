import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { ClassController } from "./class.controller.js";
import { ClassService } from "./class.service.js";

/** Quản lý lớp học và thành viên. */
@Module({
  imports: [LearningRuntimeModule],
  controllers: [ClassController],
  providers: [ClassService],
  exports: [ClassService],
})
export class ClassModule {}
