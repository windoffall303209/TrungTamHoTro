import { Injectable, Optional } from "@nestjs/common";
import { LearningRuntimeService } from "../../core/learning/learning-runtime.service.js";
import type { LearningNotification } from "../../shared/types/learning.types.js";
import * as notification_ops from "./notification.operations.js";

/** Thông báo của người dùng. */
@Injectable()
export class NotificationService {
  private readonly runtime: LearningRuntimeService;

  constructor(@Optional() runtime?: LearningRuntimeService) {
    this.runtime = runtime ?? new LearningRuntimeService();
  }

  /** Liệt kê thông báo của đúng người nhận theo thời gian mới nhất. */
  async listNotifications(recipientId: string): Promise<LearningNotification[]> {
    return await notification_ops.listNotifications(this.runtime.context, recipientId);
  }

  /** Đánh dấu toàn bộ thông báo của người nhận là đã đọc và trả danh sách mới. */
  async markAllNotificationsRead(recipientId: string): Promise<LearningNotification[]> {
    return await notification_ops.markAllNotificationsRead(this.runtime.context, recipientId);
  }

  /** Đánh dấu đã đọc bằng điều kiện recipientId để ngăn sửa thông báo người khác. */
  async markNotificationRead(
    notificationId: string,
    recipientId: string,
  ): Promise<LearningNotification> {
    return await notification_ops.markNotificationRead(
      this.runtime.context,
      notificationId,
      recipientId,
    );
  }

  /** Adapter tương thích cũ ánh xạ vai trò demo sang userId để đọc thông báo. */
  listRoleNotifications(role: string): Promise<LearningNotification[]> {
    return this.runtime.context.listNotifications(this.runtime.context.userIdForRole(role));
  }
}
