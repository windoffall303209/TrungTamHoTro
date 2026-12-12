import { Module } from "@nestjs/common";
import { AiProviderModule } from "../ai/providers/provider.module.js";
import { SystemController } from "./system.controller.js";
import { SystemService } from "./system.service.js";
import { OperationalJobWorkerService } from "./jobs/operational-job-worker.service.js";

/** Cấu hình hệ thống, hàng đợi tác vụ và giám sát. */
@Module({
  imports: [AiProviderModule],
  controllers: [SystemController],
  providers: [SystemService, OperationalJobWorkerService],
  exports: [SystemService, AiProviderModule],
})
export class SystemModule {}
