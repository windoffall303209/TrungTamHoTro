import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { ForumService } from "./forum.service.js";

/** Quản lý chủ đề và bài viết diễn đàn. */
@Module({
  imports: [LearningRuntimeModule],
  providers: [ForumService],
  exports: [ForumService],
})
export class ForumModule {}
