import { Module } from "@nestjs/common";
import { AiProviderService } from "./ai-provider.service.js";

/** Quản lý cấu hình và kết nối nhà cung cấp AI. */
@Module({
  providers: [AiProviderService],
  exports: [AiProviderService],
})
export class AiProviderModule {}
