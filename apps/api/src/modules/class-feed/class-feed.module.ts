import { Module } from "@nestjs/common";
import { ClassFeedController } from "./class-feed.controller.js";
import { ClassFeedService } from "./class-feed.service.js";

/** Quản lý bài đăng và bình luận trên bảng tin lớp. */
@Module({
  controllers: [ClassFeedController],
  providers: [ClassFeedService],
})
export class ClassFeedModule {}
