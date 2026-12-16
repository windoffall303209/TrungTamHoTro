import { Controller, Get, Param, Patch } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequireAuthentication } from "../../core/decorators/require-permissions.decorator.js";
import type { LearningNotification } from "../../shared/types/learning.types.js";
import { NotificationService } from "./notification.service.js";

@ApiTags("Notification")
@Controller()
/** Đọc và đánh dấu thông báo cá nhân. */
export class NotificationController {
  constructor(
    private readonly learning: NotificationService,
  ) {}

  @Get("notifications") @RequireAuthentication()
  /** Dùng cùng kho thông báo cho mọi vai trò đã xác thực. */
  listRoleNotifications(@CurrentSession() session: AuthenticatedSession): Promise<LearningNotification[]> {
    return this.learning.listNotifications(session.user.id);
  }

  @Patch("notifications/read-all") @RequireAuthentication()
  /** Đánh dấu toàn bộ thông báo của tài khoản là đã đọc trong một request. */
  markAllRoleNotificationsRead(@CurrentSession() session: AuthenticatedSession): Promise<LearningNotification[]> {
    return this.learning.markAllNotificationsRead(session.user.id);
  }

  @Patch("notifications/:notificationId/read") @RequireAuthentication()
  /** Đánh dấu đã đọc ở endpoint dùng chung cho mọi vai trò. */
  markRoleNotificationRead(@Param("notificationId") notificationId: string, @CurrentSession() session: AuthenticatedSession): Promise<LearningNotification> {
    return this.learning.markNotificationRead(notificationId, session.user.id);
  }
}
