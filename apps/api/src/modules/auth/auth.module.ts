import { AuthRepository } from "./auth.repository.js";
import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { PermissionGuard } from "../../core/guards/permission.guard.js";
import { AccountController } from "./account.controller.js";
import { SessionController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { CsrfGuard } from "../../core/guards/csrf.guard.js";

@Global()
@Module({
  controllers: [SessionController, AccountController],
  providers: [AuthService, AuthRepository, { provide: APP_GUARD, useClass: PermissionGuard }, { provide: APP_GUARD, useClass: CsrfGuard }],
  exports: [AuthService],
})
/** Đăng ký API phiên/tài khoản và áp dụng guard phân quyền, CSRF trên toàn ứng dụng. */
export class AuthModule {}
