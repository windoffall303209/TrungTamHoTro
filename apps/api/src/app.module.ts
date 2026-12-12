import { MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { AppThrottlerGuard, AUTH_THROTTLER, IP_THROTTLER } from "./modules/auth/auth-rate-limit.js";
import { RequestIdMiddleware } from "./core/http/request-id.middleware.js";
import { validateEnvironment, type Environment } from "./core/config/environment.js";
import { DatabaseModule } from "./core/database/database.module.js";
import { HealthModule } from "./modules/health/health.module.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { UserModule } from "./modules/users/user.module.js";
import { LearningModule } from "./modules/learning.module.js";
import { SystemModule } from "./modules/system/system.module.js";
import { InfrastructureModule } from "./infrastructure/infrastructure.module.js";
import { ObservabilityModule } from "./infrastructure/monitoring/observability.module.js";
import { MaintenanceGuard } from "./core/guards/maintenance.guard.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ["../../.env", ".env"],
      validate: validateEnvironment,
      cache: true,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => ({
        throttlers: [
          {
            name: "default",
            ttl: config.get("RATE_LIMIT_TTL_MS", { infer: true }),
            limit: config.get("RATE_LIMIT_MAX", { infer: true }),
          },
          {
            // Trần theo IP chặn lạm dụng khi throttler mặc định đếm theo phiên đăng nhập.
            name: IP_THROTTLER,
            ttl: config.get("RATE_LIMIT_TTL_MS", { infer: true }),
            limit: config.get("RATE_LIMIT_IP_MAX", { infer: true }),
          },
          {
            // Chỉ áp cho route gắn @AuthRateLimit(), đếm theo cặp IP + tài khoản.
            name: AUTH_THROTTLER,
            ttl: config.get("AUTH_RATE_LIMIT_TTL_MS", { infer: true }),
            limit: config.get("AUTH_RATE_LIMIT_MAX", { infer: true }),
          },
        ],
      }),
    }),
    DatabaseModule,
    InfrastructureModule,
    ObservabilityModule,
    AuthModule,
    UserModule,
    LearningModule,
    HealthModule,
    SystemModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: MaintenanceGuard },
  ],
})
/** Module gốc ghép cấu hình, hạ tầng và các miền nghiệp vụ của API. */
export class AppModule implements NestModule {
  /** Gắn request ID cho mọi route trước khi request đi qua guard/interceptor. */
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("{*path}");
  }
}
