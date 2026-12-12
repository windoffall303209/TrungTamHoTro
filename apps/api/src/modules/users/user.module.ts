import { Module } from "@nestjs/common";
import { InfrastructureModule } from "../../infrastructure/infrastructure.module.js";
import { UserController } from "./user.controller.js";
import { UserService } from "./user.service.js";

@Module({
  imports: [InfrastructureModule],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
/** Đóng gói API và nghiệp vụ quản trị người dùng, vai trò, quyền và audit danh tính. */
export class UserModule {}
