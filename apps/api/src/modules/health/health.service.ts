import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../../core/database/prisma.service.js";

export interface HealthStatus {
  status: "ok";
  service: string;
  database: "connect-on-start" | "lazy";
  uptimeSeconds: number;
}

@Injectable()
/** Kiểm tra trạng thái sống của tiến trình và khả năng sẵn sàng của cơ sở dữ liệu khi bật kết nối sớm. */
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  /** Trả uptime, chế độ kết nối database và xác minh kết nối PostgreSQL khi DATABASE_CONNECT_ON_START=true. */
  async getStatus(): Promise<HealthStatus> {
    const startupEnabled = this.prisma.isStartupConnectionEnabled();
    if (startupEnabled) {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
      } catch {
        throw new ServiceUnavailableException("Cơ sở dữ liệu chưa sẵn sàng.");
      }
    }
    return {
      status: "ok",
      service: "teaching-support-api",
      database: startupEnabled ? "connect-on-start" : "lazy",
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}
