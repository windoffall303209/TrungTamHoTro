import { Controller, Get, Optional, Param, Patch, Sse } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Observable } from "rxjs";
import { defer, finalize } from "rxjs";
import { DatabaseEventsService, type SnapshotStreamEvent } from "../../core/database/database-events.service.js";
import { MetricsService } from "../../infrastructure/monitoring/metrics.service.js";
import { AuthService, type AuthenticatedSession } from "../auth/auth.service.js";
import { CurrentSession } from "../../core/decorators/current-session.decorator.js";
import { RequireAuthentication } from "../../core/decorators/require-permissions.decorator.js";
import type { LearningNotification } from "../../shared/types/learning.types.js";
import { NotificationService } from "./notification.service.js";

@ApiTags("Notification")
@Controller()
/** Thông báo cá nhân và luồng cập nhật. */
export class NotificationController {
  constructor(
    private readonly learning: NotificationService,
    @Optional() private readonly databaseEvents?: DatabaseEventsService,
    @Optional() private readonly metrics?: MetricsService,
    @Optional() private readonly auth?: AuthService,
  ) {}

  @Get("notifications") @RequireAuthentication()
  /** Dùng cùng kho thông báo cho mọi vai trò đã xác thực. */
  listRoleNotifications(@CurrentSession() session: AuthenticatedSession): Promise<LearningNotification[]> {
    return this.learning.listNotifications(session.user.id);
  }

  /** Đồng bộ thay đổi thông báo qua SSE theo đúng tài khoản đăng nhập, kể cả giữa nhiều thiết bị. */
  @Sse("notifications/events") @RequireAuthentication()
  watchRoleNotifications(@CurrentSession() session: AuthenticatedSession): Observable<SnapshotStreamEvent<LearningNotification[]>> {
    if (!this.databaseEvents) throw new Error("Database event listener is unavailable.");
    const events = this.databaseEvents;
    return defer(() => {
      const release = this.metrics?.trackSseConnection("notifications");
      const stream$ = events.watchSnapshot("notification", session.user.id, () => this.learning.listNotifications(session.user.id));
      const guarded$ = this.auth ? this.auth.guardSseStream(session, stream$) : stream$;
      return guarded$.pipe(finalize(() => release?.()));
    });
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
