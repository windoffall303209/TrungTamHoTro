import { Module } from "@nestjs/common";
import { LearningRuntimeModule } from "../../core/learning/learning-runtime.module.js";
import { LiveSessionController } from "./live-session.controller.js";
import { LiveSessionService } from "./live-session.service.js";

/** Quản lý lịch học trực tuyến và bản ghi. */
@Module({
  imports: [LearningRuntimeModule],
  controllers: [LiveSessionController],
  providers: [LiveSessionService],
  exports: [LiveSessionService],
})
export class LiveSessionModule {}
