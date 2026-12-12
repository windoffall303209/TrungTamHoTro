import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { ChatModule } from "../chat/chat.module.js";
import { NotificationController } from "./notification.controller.js";
import { RealtimeController } from "./realtime.controller.js";
import { NotificationService } from "./notification.service.js";

/** Quản lý thông báo và luồng cập nhật kết hợp với tin nhắn. */
@Module({
  imports: [LearningRuntimeModule, ChatModule],
  controllers: [NotificationController, RealtimeController],
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationModule {}
